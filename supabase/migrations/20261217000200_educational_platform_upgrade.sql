-- Comprehensive Educational Platform Upgrade (Additive & Idempotent)
-- Preserves all existing tables, rows, auth, RLS, and RPC contracts.
begin;

-- 1. New granular permissions
insert into public.admin_permissions(permission_key,label,group_name) values
 ('content.manage.article','إدارة المقالات العلمية','المحتوى'),
 ('fatwa_inbox.approve','اعتماد ونشر الفتاوى','الفتاوى'),
 ('community.manage','إدارة التعليقات والبلاغات','التفاعل')
on conflict(permission_key) do update set label=excluded.label,group_name=excluded.group_name;

with grants(slug,permission_key) as (values
 ('owner','content.manage.article'),('owner','fatwa_inbox.approve'),('owner','community.manage'),
 ('general_manager','content.manage.article'),('general_manager','community.manage'),
 ('content_manager','content.manage.article'),('content_manager','community.manage'),
 ('publisher','content.manage.article')
)
insert into public.admin_role_permissions(role_id,permission_key)
select r.id,g.permission_key from grants g join public.admin_roles r on r.slug=g.slug
on conflict do nothing;

-- 2. Content extensions & Scientific Articles
alter table public.content_items
 add column if not exists is_featured boolean not null default false,
 add column if not exists comments_enabled boolean not null default true;

alter table public.video_lessons
 add column if not exists subtitle_asset_id uuid references public.media_assets(id) on delete restrict,
 add column if not exists duration_seconds integer check(duration_seconds is null or duration_seconds>=0),
 add column if not exists is_featured boolean not null default false;

alter table public.audio_lessons
 add column if not exists duration_seconds integer check(duration_seconds is null or duration_seconds>=0);

alter table public.books
 add column if not exists is_featured boolean not null default false;

alter table public.fatwas
 add column if not exists is_pinned boolean not null default false,
 add column if not exists responder_name text not null default '',
 add column if not exists hide_requester_name boolean not null default false;

create table if not exists public.articles(
 content_id uuid primary key,
 kind public.content_kind generated always as ('article'::public.content_kind) stored,
 author text not null default 'الشيخ إمام بن علي الأثري',
 body text not null check(length(trim(body))>0),
 reading_minutes integer check(reading_minutes is null or reading_minutes>0),
 source text not null default '',
 reference text,
 issued_on date,
 foreign key(content_id,kind) references public.content_items(id,kind) on delete restrict
);

alter table public.articles enable row level security;
revoke all on public.articles from public,anon,authenticated;
grant select,insert,update,delete on public.articles to authenticated;
drop policy if exists read_detail on public.articles;
create policy read_detail on public.articles for select to authenticated using(athari_private.read_content(content_id));
drop policy if exists write_detail on public.articles;
create policy write_detail on public.articles for all to authenticated using(athari_private.edit_content(content_id)) with check(athari_private.edit_content(content_id));

drop trigger if exists guard_detail on public.articles;
create trigger guard_detail before insert or update or delete on public.articles for each row execute function athari_private.guard_detail();
drop trigger if exists audit_change on public.articles;
create trigger audit_change after insert or update or delete on public.articles for each row execute function athari_private.audit_change();

-- Update guard_publish to support articles and preserve scheduled published_at when explicitly supplied.
create or replace function athari_private.guard_publish()
returns trigger language plpgsql set search_path='' as $$
declare ok boolean; aid uuid;
begin
 if tg_op='UPDATE' and new.kind<>old.kind then raise exception 'Immutable content kind'; end if;
 if new.status='Published' and (tg_op='INSERT' or old.status is distinct from new.status)
    and not athari_private.admin_has_permission('content.publish') then raise exception 'Publish permission required'; end if;
 if new.status='Published' then
  if new.deleted_at is not null then raise exception 'Archive before deleting'; end if;
  case new.kind
   when 'audio' then select asset_id into aid from public.audio_lessons where content_id=new.id; ok:=found;
   when 'video' then select asset_id into aid from public.video_lessons where content_id=new.id; ok:=found;
   when 'book' then select asset_id into aid from public.books where content_id=new.id; ok:=found;
   when 'clip' then select asset_id into aid from public.daawa_clips where content_id=new.id; ok:=found;
   when 'transcript' then select exists(select 1 from public.transcripts where content_id=new.id) into ok;
   when 'fatwa' then select attachment_id into aid from public.fatwas where content_id=new.id; ok:=found;
   when 'article' then select exists(select 1 from public.articles where content_id=new.id) into ok;
  end case;
  if not coalesce(ok,false) then raise exception 'Content details required'; end if;
  if aid is not null and not exists(select 1 from public.media_assets where id=aid and status='Ready') then raise exception 'Media not ready'; end if;
  if new.cover_id is not null and not exists(select 1 from public.media_assets where id=new.cover_id and status='Ready') then raise exception 'Cover not ready'; end if;
  if new.published_at is null then
   if tg_op='INSERT' or old.status<>'Published' then new.published_at=now(); else new.published_at=old.published_at; end if;
  end if;
 else
  if new.status='Draft' then new.published_at=null; end if;
 end if;
 return new;
end $$;

-- Extend admin_save_content to handle articles, scheduling, featured flag, comments toggle, and video subtitle/duration.
create or replace function public.admin_save_content(p_id uuid,p_kind public.content_kind,p_data jsonb,p_detail jsonb,p_publish boolean,p_tags uuid[])
returns uuid language plpgsql security invoker set search_path='' as $$
declare cid uuid; a uuid; old_status public.content_status; scheduled_at timestamptz;
begin
 if not athari_private.is_admin() or not athari_private.can_manage_content(p_kind) then raise exception 'Access denied'; end if;
 if p_publish and not athari_private.admin_has_permission('content.publish') then raise exception 'Publish permission required'; end if;
 scheduled_at:=nullif(p_data->>'published_at','')::timestamptz;
 if p_id is null then
  if not athari_private.admin_has_permission('content.create') then raise exception 'Create permission required'; end if;
  insert into public.content_items(kind,title,slug,summary,description,speaker,category_id,cover_id,allow_download,is_featured,comments_enabled,published_at)
  values(
   p_kind,p_data->>'title',p_data->>'slug',coalesce(p_data->>'summary',''),coalesce(p_data->>'description',''),
   p_data->>'speaker',nullif(p_data->>'category_id','')::uuid,nullif(p_data->>'cover_id','')::uuid,
   coalesce((p_data->>'allow_download')::boolean,false),
   coalesce((p_data->>'is_featured')::boolean,false),
   coalesce((p_data->>'comments_enabled')::boolean,true),
   scheduled_at
  ) returning id into cid;
 else
  select status into old_status from public.content_items where id=p_id and kind=p_kind and deleted_at is null and athari_private.can_edit(created_by) and athari_private.can_manage_content(kind) for update;
  if not found then raise exception 'Access denied'; end if;
  update public.content_items set
   status='Draft',
   title=p_data->>'title',
   slug=p_data->>'slug',
   summary=coalesce(p_data->>'summary',''),
   description=coalesce(p_data->>'description',''),
   speaker=p_data->>'speaker',
   category_id=nullif(p_data->>'category_id','')::uuid,
   cover_id=nullif(p_data->>'cover_id','')::uuid,
   allow_download=coalesce((p_data->>'allow_download')::boolean,false),
   is_featured=coalesce((p_data->>'is_featured')::boolean,false),
   comments_enabled=coalesce((p_data->>'comments_enabled')::boolean,true),
   published_at=scheduled_at
  where id=p_id returning id into cid;
 end if;
 a:=nullif(p_detail->>'asset_id','')::uuid;
 if a is null and p_id is not null and (case p_kind
  when 'audio' then exists(select 1 from public.audio_lessons where content_id=cid)
  when 'video' then exists(select 1 from public.video_lessons where content_id=cid)
  when 'clip' then exists(select 1 from public.daawa_clips where content_id=cid)
  when 'book' then exists(select 1 from public.books where content_id=cid)
  else false end) then raise exception 'Select the existing file or a replacement'; end if;
 if a is not null and not exists(select 1 from public.media_assets where id=a and status='Ready' and (case p_kind when 'audio' then mime_type like 'audio/%' when 'video' then mime_type like 'video/%' when 'clip' then mime_type like 'video/%' when 'book' then mime_type='application/pdf' else false end)) then raise exception 'Invalid media'; end if;
 case p_kind
  when 'audio' then if a is not null then insert into public.audio_lessons(content_id,asset_id,recorded_on,duration_seconds) values(cid,a,nullif(p_detail->>'recorded_on','')::date,nullif(p_detail->>'duration_seconds','')::int) on conflict(content_id) do update set asset_id=excluded.asset_id,recorded_on=excluded.recorded_on,duration_seconds=excluded.duration_seconds; end if;
  when 'video' then if a is not null then insert into public.video_lessons(content_id,asset_id,recorded_on,quality,duration_seconds,subtitle_asset_id,is_featured) values(cid,a,nullif(p_detail->>'recorded_on','')::date,p_detail->>'quality',nullif(p_detail->>'duration_seconds','')::int,nullif(p_detail->>'subtitle_asset_id','')::uuid,coalesce((p_data->>'is_featured')::boolean,false)) on conflict(content_id) do update set asset_id=excluded.asset_id,recorded_on=excluded.recorded_on,quality=excluded.quality,duration_seconds=excluded.duration_seconds,subtitle_asset_id=excluded.subtitle_asset_id,is_featured=excluded.is_featured; end if;
  when 'clip' then if a is not null then insert into public.daawa_clips(content_id,asset_id) values(cid,a) on conflict(content_id) do update set asset_id=excluded.asset_id; end if;
  when 'book' then if a is not null then insert into public.books(content_id,asset_id,author,editor,publisher,page_count,issued_on,is_featured) values(cid,a,p_detail->>'author',p_detail->>'editor',p_detail->>'publisher',nullif(p_detail->>'page_count','')::int,nullif(p_detail->>'issued_on','')::date,coalesce((p_data->>'is_featured')::boolean,false)) on conflict(content_id) do update set asset_id=excluded.asset_id,author=excluded.author,editor=excluded.editor,publisher=excluded.publisher,page_count=excluded.page_count,issued_on=excluded.issued_on,is_featured=excluded.is_featured; end if;
  when 'transcript' then insert into public.transcripts(content_id,body,related_content_id) values(cid,p_detail->>'body',nullif(p_detail->>'related_content_id','')::uuid) on conflict(content_id) do update set body=excluded.body,related_content_id=excluded.related_content_id;
  when 'fatwa' then insert into public.fatwas(content_id,question,answer,source,reference,issued_on,attachment_id) values(cid,p_detail->>'question',p_detail->>'answer',p_detail->>'source',p_detail->>'reference',nullif(p_detail->>'issued_on','')::date,nullif(p_detail->>'attachment_id','')::uuid) on conflict(content_id) do update set question=excluded.question,answer=excluded.answer,source=excluded.source,reference=excluded.reference,issued_on=excluded.issued_on,attachment_id=excluded.attachment_id;
  when 'article' then insert into public.articles(content_id,author,body,reading_minutes,source,reference,issued_on) values(cid,coalesce(nullif(p_detail->>'author',''),p_data->>'speaker'),p_detail->>'body',nullif(p_detail->>'reading_minutes','')::int,coalesce(p_detail->>'source',''),p_detail->>'reference',nullif(p_detail->>'issued_on','')::date) on conflict(content_id) do update set author=excluded.author,body=excluded.body,reading_minutes=excluded.reading_minutes,source=excluded.source,reference=excluded.reference,issued_on=excluded.issued_on;
 end case;
 delete from public.content_tags where content_id=cid and not(tag_id=any(coalesce(p_tags,'{}'::uuid[])));
 insert into public.content_tags(content_id,tag_id) select cid,x from unnest(coalesce(p_tags,'{}'::uuid[])) x on conflict do nothing;
 if p_publish then update public.content_items set status='Published',published_at=coalesce(scheduled_at,now()) where id=cid; end if;
 return cid;
end $$;
revoke all on function public.admin_save_content(uuid,public.content_kind,jsonb,jsonb,boolean,uuid[]) from public,anon;
grant execute on function public.admin_save_content(uuid,public.content_kind,jsonb,jsonb,boolean,uuid[]) to authenticated;

-- 3. Courses, Units, Lessons, Certificates & Surveys
alter table public.courses
 add column if not exists objectives text[] not null default '{}',
 add column if not exists level text not null default 'beginner' check(level in ('beginner','intermediate','advanced','all')),
 add column if not exists instructor_name text not null default 'الشيخ إمام بن علي الأثري',
 add column if not exists estimated_minutes integer check(estimated_minutes is null or estimated_minutes>=0),
 add column if not exists is_featured boolean not null default false,
 add column if not exists certificate_enabled boolean not null default true,
 add column if not exists pass_required_for_certificate boolean not null default true;

alter table public.course_lessons
 add column if not exists attachment_id uuid references public.media_assets(id) on delete restrict,
 add column if not exists body text not null default '',
 add column if not exists lesson_type text not null default 'video' check(lesson_type in ('video','audio','reading','attachment'));

do $$
declare c_name text;
begin
 for c_name in
  select conname from pg_constraint
  where conrelid='public.course_lessons'::regclass and contype='c'
    and pg_get_constraintdef(oid) like '%external_video_url%'
 loop
  execute format('alter table public.course_lessons drop constraint %I', c_name);
 end loop;
 if not exists (select 1 from pg_constraint where conname='course_lessons_payload_check' and conrelid='public.course_lessons'::regclass) then
  alter table public.course_lessons add constraint course_lessons_payload_check
   check(content_id is not null or asset_id is not null or external_video_url is not null or attachment_id is not null or length(btrim(body))>0);
 end if;
end $$;

alter table public.course_enrollments
 add column if not exists last_lesson_id uuid references public.course_lessons(id) on delete set null,
 add column if not exists last_accessed_at timestamptz;

create table if not exists public.course_certificates(
 id uuid primary key default gen_random_uuid(),
 course_id uuid not null references public.courses(id) on delete restrict,
 user_id uuid not null references public.profiles(id) on delete cascade,
 certificate_code text not null unique,
 student_name text not null,
 course_title text not null,
 issued_at timestamptz not null default now(),
 unique(course_id,user_id)
);
alter table public.course_certificates enable row level security;
revoke all on public.course_certificates from public,anon,authenticated;
grant select on public.course_certificates to authenticated;
drop policy if exists course_certificates_own_read on public.course_certificates;
create policy course_certificates_own_read on public.course_certificates for select to authenticated
 using(user_id=auth.uid() or athari_private.admin_has_permission('courses.manage'));

create table if not exists public.course_evaluations(
 id uuid primary key default gen_random_uuid(),
 course_id uuid not null references public.courses(id) on delete cascade,
 user_id uuid not null references public.profiles(id) on delete cascade,
 rating integer not null check(rating between 1 and 5),
 clarity_rating integer check(clarity_rating is null or clarity_rating between 1 and 5),
 benefit_rating integer check(benefit_rating is null or benefit_rating between 1 and 5),
 feedback text not null default '' check(length(feedback)<=2000),
 created_at timestamptz not null default now(),
 unique(course_id,user_id)
);
alter table public.course_evaluations enable row level security;
revoke all on public.course_evaluations from public,anon,authenticated;
grant select,insert,update on public.course_evaluations to authenticated;
drop policy if exists course_evaluations_own on public.course_evaluations;
create policy course_evaluations_own on public.course_evaluations for all to authenticated
 using(user_id=auth.uid() or athari_private.admin_has_permission('courses.manage'))
 with check(user_id=auth.uid() and exists(select 1 from public.courses c where c.id=course_id and c.status='Published' and c.deleted_at is null));

-- 4. Assessments & Question Bank enhancements
alter table public.assessments
 add column if not exists course_section_id uuid references public.course_sections(id) on delete set null,
 add column if not exists is_final_exam boolean not null default false,
 add column if not exists shuffle_options boolean not null default true,
 add column if not exists show_result_immediately boolean not null default true,
 add column if not exists display_mode text not null default 'one_by_one' check(display_mode in ('one_by_one','all_at_once')),
 add column if not exists target_group text not null default 'all' check(target_group in ('all','enrolled','specific'));

alter table public.course_sections
 add column if not exists assessment_id uuid references public.assessments(id) on delete set null;

create table if not exists public.assessment_target_users(
 assessment_id uuid not null references public.assessments(id) on delete cascade,
 user_id uuid not null references public.profiles(id) on delete cascade,
 primary key(assessment_id,user_id)
);
alter table public.assessment_target_users enable row level security;
revoke all on public.assessment_target_users from public,anon,authenticated;
grant select,insert,delete on public.assessment_target_users to authenticated;
drop policy if exists assessment_targets_read on public.assessment_target_users;
create policy assessment_targets_read on public.assessment_target_users for select to authenticated
 using(user_id=auth.uid() or athari_private.admin_has_permission('assessments.manage'));
drop policy if exists assessment_targets_admin on public.assessment_target_users;
create policy assessment_targets_admin on public.assessment_target_users for all to authenticated
 using(athari_private.admin_has_permission('assessments.manage'))
 with check(athari_private.admin_has_permission('assessments.manage'));

alter table public.assessment_questions
 add column if not exists accepted_answers text[] not null default '{}',
 add column if not exists category_id uuid references public.categories(id) on delete set null,
 add column if not exists is_bank_item boolean not null default false;

do $$
declare c_name text;
begin
 for c_name in
  select conname from pg_constraint
  where conrelid='public.assessment_questions'::regclass and contype='c'
    and pg_get_constraintdef(oid) like '%question_type%'
 loop
  execute format('alter table public.assessment_questions drop constraint %I', c_name);
 end loop;
 alter table public.assessment_questions add constraint assessment_questions_type_check
  check(question_type in ('single_choice','multiple_choice','true_false','fill_blank','short_answer','essay'));
end $$;

-- Update update_course_lesson_progress to track last watched lesson & auto-complete enrollment
create or replace function public.update_course_lesson_progress(p_lesson uuid,p_position integer,p_completed boolean default false)
returns void language plpgsql security definer set search_path='' as $$
declare cid uuid; access text; total_lessons integer; done_lessons integer;
begin
 if auth.uid() is null then raise exception 'Sign in required'; end if;
 select c.id,c.access_level into cid,access
 from public.course_lessons l join public.course_sections s on s.id=l.section_id
 join public.courses c on c.id=s.course_id
 where l.id=p_lesson and c.status='Published' and c.deleted_at is null;
 if cid is null then raise exception 'Lesson unavailable'; end if;
 if access='enrolled' and not exists(select 1 from public.course_enrollments e where e.course_id=cid and e.user_id=auth.uid() and e.status in ('active','completed')) then
  raise exception 'Enrollment required';
 end if;
 insert into public.course_lesson_progress(user_id,lesson_id,position_seconds,completed)
 values(auth.uid(),p_lesson,greatest(0,least(coalesce(p_position,0),86400)),coalesce(p_completed,false))
 on conflict(user_id,lesson_id) do update set
  position_seconds=greatest(public.course_lesson_progress.position_seconds,excluded.position_seconds),
  completed=public.course_lesson_progress.completed or excluded.completed,updated_at=now();
 insert into public.course_enrollments(course_id,user_id,status,last_lesson_id,last_accessed_at)
 values(cid,auth.uid(),'active',p_lesson,now())
 on conflict(course_id,user_id) do update set last_lesson_id=p_lesson,last_accessed_at=now();
 select count(*) into total_lessons from public.course_lessons l join public.course_sections s on s.id=l.section_id where s.course_id=cid;
 select count(*) into done_lessons from public.course_lesson_progress p join public.course_lessons l on l.id=p.lesson_id join public.course_sections s on s.id=l.section_id where s.course_id=cid and p.user_id=auth.uid() and p.completed;
 if total_lessons>0 and done_lessons>=total_lessons then
  update public.course_enrollments set status='completed',completed_at=coalesce(completed_at,now()) where course_id=cid and user_id=auth.uid() and status='active';
 end if;
end $$;
revoke all on function public.update_course_lesson_progress(uuid,integer,boolean) from public,anon;
grant execute on function public.update_course_lesson_progress(uuid,integer,boolean) to authenticated;

-- Issue completion certificate (strictly NOT an academic ijaza)
create or replace function public.issue_course_certificate(p_course uuid)
returns uuid language plpgsql security definer set search_path='' as $$
declare c_row public.courses%rowtype; p_row public.profiles%rowtype;
 total_lessons integer; done_lessons integer; final_exam_id uuid; cert_id uuid; cert_code text;
begin
 if auth.uid() is null then raise exception 'Sign in required'; end if;
 select * into c_row from public.courses where id=p_course and status='Published' and deleted_at is null;
 if not found or not c_row.certificate_enabled then raise exception 'Certificate unavailable'; end if;
 select count(*) into total_lessons from public.course_lessons l join public.course_sections s on s.id=l.section_id where s.course_id=p_course;
 select count(*) into done_lessons from public.course_lesson_progress p join public.course_lessons l on l.id=p.lesson_id join public.course_sections s on s.id=l.section_id where s.course_id=p_course and p.user_id=auth.uid() and p.completed;
 if total_lessons=0 or done_lessons<total_lessons then raise exception 'Course lessons not completed'; end if;
 if c_row.pass_required_for_certificate then
  select id into final_exam_id from public.assessments where course_id=p_course and is_final_exam and status='Published' limit 1;
  if final_exam_id is not null and not exists(select 1 from public.assessment_attempts where assessment_id=final_exam_id and user_id=auth.uid() and status='graded' and passed=true) then
   raise exception 'Final exam not passed';
  end if;
 end if;
 select id into cert_id from public.course_certificates where course_id=p_course and user_id=auth.uid();
 if cert_id is not null then return cert_id; end if;
 select * into p_row from public.profiles where id=auth.uid();
 cert_code:='ATH-'||to_char(now(),'YYYY')||'-'||upper(substr(replace(gen_random_uuid()::text,'-',''),1,8));
 insert into public.course_certificates(course_id,user_id,certificate_code,student_name,course_title)
 values(p_course,auth.uid(),cert_code,coalesce(nullif(btrim(p_row.display_name),''),'طالب علم'),c_row.title)
 returning id into cert_id;
 return cert_id;
end $$;
revoke all on function public.issue_course_certificate(uuid) from public,anon;
grant execute on function public.issue_course_certificate(uuid) to authenticated;

-- 5. Expand notifications check before updating triggers
do $$
declare c_name text;
begin
 for c_name in
  select conname from pg_constraint
  where conrelid='public.user_notifications'::regclass and contype='c'
    and pg_get_constraintdef(oid) like '%notification_type%'
 loop
  execute format('alter table public.user_notifications drop constraint %I', c_name);
 end loop;
 alter table public.user_notifications add constraint user_notifications_type_check
  check(notification_type in ('content','series','live','course','assessment','fatwa','announcement','admin_alert','system'));
end $$;

alter table public.notification_preferences
 add column if not exists new_courses boolean not null default true,
 add column if not exists new_assessments boolean not null default true,
 add column if not exists exam_results boolean not null default true,
 add column if not exists fatwa_replies boolean not null default true,
 add column if not exists announcements boolean not null default true;

-- Update assessment RPCs to handle target_group, fill_blank, essay, and notifications
create or replace function public.start_assessment_attempt(p_assessment uuid)
returns uuid language plpgsql security definer set search_path='' as $$
declare a public.assessments%rowtype; result_id uuid; used_count integer;
begin
 if auth.uid() is null then raise exception 'Sign in required'; end if;
 perform pg_advisory_xact_lock(hashtextextended(auth.uid()::text||':'||p_assessment::text,0));
 select * into a from public.assessments where id=p_assessment and status='Published' for share;
 if not found then raise exception 'Assessment unavailable'; end if;
 if a.available_from is not null and a.available_from>now() then raise exception 'Assessment not open'; end if;
 if a.available_until is not null and a.available_until<=now() then raise exception 'Assessment closed'; end if;
 if a.target_group='specific' and not exists(select 1 from public.assessment_target_users u where u.assessment_id=p_assessment and u.user_id=auth.uid()) then
  raise exception 'Not invited to this assessment';
 end if;
 if (a.target_group='enrolled' or (a.course_id is not null and exists(select 1 from public.courses c where c.id=a.course_id and c.access_level='enrolled')))
  and a.course_id is not null
  and not exists(select 1 from public.course_enrollments e where e.course_id=a.course_id and e.user_id=auth.uid() and e.status in ('active','completed')) then
  raise exception 'Course enrollment required';
 end if;
 select count(*) into used_count from public.assessment_attempts where assessment_id=p_assessment and user_id=auth.uid();
 if a.max_attempts is not null and used_count>=a.max_attempts then raise exception 'Maximum attempts reached'; end if;
 insert into public.assessment_attempts(assessment_id,user_id) values(p_assessment,auth.uid()) returning id into result_id;
 return result_id;
end $$;
revoke all on function public.start_assessment_attempt(uuid) from public,anon;
grant execute on function public.start_assessment_attempt(uuid) to authenticated;

create or replace function public.save_assessment_answer(p_attempt uuid,p_question uuid,p_options uuid[] default '{}',p_answer text default null)
returns void language plpgsql security definer set search_path='' as $$
declare a public.assessment_attempts%rowtype; exam public.assessments%rowtype;
 q public.assessment_questions%rowtype; valid_count integer; chosen_count integer;
begin
 if auth.uid() is null then raise exception 'Sign in required'; end if;
 select * into a from public.assessment_attempts
 where id=p_attempt and user_id=auth.uid() and status='in_progress' for update;
 if not found then raise exception 'Attempt unavailable'; end if;
 select * into exam from public.assessments where id=a.assessment_id;
 if exam.duration_minutes is not null and now()>a.started_at+make_interval(mins=>exam.duration_minutes) then
  update public.assessment_attempts set status='expired',submitted_at=now() where id=p_attempt;
  return;
 end if;
 if exam.available_until is not null and now()>exam.available_until then
  update public.assessment_attempts set status='expired',submitted_at=now() where id=p_attempt;
  return;
 end if;
 select * into q from public.assessment_questions where id=p_question and assessment_id=a.assessment_id;
 if not found then raise exception 'Question unavailable'; end if;
 chosen_count:=coalesce(cardinality(p_options),0);
 if q.question_type in ('single_choice','true_false','multiple_choice') then
  if length(coalesce(p_answer,''))>0 then raise exception 'Text answer not allowed for this question'; end if;
  if q.question_type in ('single_choice','true_false') and chosen_count>1 then raise exception 'Choose one option'; end if;
  if chosen_count>0 then
   select count(*) into valid_count from public.assessment_options
    where question_id=p_question and id=any(p_options);
   if valid_count<>chosen_count then raise exception 'Invalid or duplicate answer options'; end if;
  end if;
 else
  if chosen_count>0 then raise exception 'Options not allowed for text question'; end if;
  if length(coalesce(p_answer,''))>10000 then raise exception 'Answer too long'; end if;
 end if;
 insert into public.assessment_answers(attempt_id,question_id,selected_option_ids,answer_text)
 values(p_attempt,p_question,coalesce(p_options,'{}'::uuid[]),nullif(trim(coalesce(p_answer,'')),''))
 on conflict(attempt_id,question_id) do update
 set selected_option_ids=excluded.selected_option_ids,answer_text=excluded.answer_text,
     awarded_points=null,is_correct=null;
end $$;
revoke all on function public.save_assessment_answer(uuid,uuid,uuid[],text) from public,anon;
grant execute on function public.save_assessment_answer(uuid,uuid,uuid[],text) to authenticated;

create or replace function public.submit_assessment_attempt(p_attempt uuid)
returns table(score numeric,max_score numeric,passed boolean,needs_manual_review boolean)
language plpgsql security definer set search_path='' as $$
declare a public.assessment_attempts%rowtype; exam public.assessments%rowtype;
 total numeric:=0; earned numeric:=0; q record; ans public.assessment_answers%rowtype;
 correct_ids uuid[]; selected_count integer; correct_count integer;
 manual boolean:=false; pass_value numeric; norm_ans text; is_match boolean;
begin
 if auth.uid() is null then raise exception 'Sign in required'; end if;
 select * into a from public.assessment_attempts
 where id=p_attempt and user_id=auth.uid() and status='in_progress' for update;
 if not found then raise exception 'Attempt not available'; end if;
 select * into exam from public.assessments where id=a.assessment_id;
 pass_value:=exam.pass_mark;
 if (exam.duration_minutes is not null and now()>a.started_at+make_interval(mins=>exam.duration_minutes))
    or (exam.available_until is not null and now()>exam.available_until) then
  update public.assessment_attempts set status='expired',submitted_at=now() where id=p_attempt;
  return query select null::numeric,null::numeric,null::boolean,false;
  return;
 end if;
 for q in select id,question_type,points,accepted_answers from public.assessment_questions where assessment_id=a.assessment_id loop
  total:=total+q.points;
  select * into ans from public.assessment_answers where attempt_id=p_attempt and question_id=q.id;
  if q.question_type in ('short_answer','essay') then
   if ans.id is not null and length(trim(coalesce(ans.answer_text,'')))>0 then
    manual:=true;
    update public.assessment_answers set awarded_points=null,is_correct=null where id=ans.id;
   elsif ans.id is not null then
    update public.assessment_answers set awarded_points=0,is_correct=false where id=ans.id;
   end if;
   continue;
  end if;
  if q.question_type='fill_blank' then
   norm_ans:=public.normalize_arabic(btrim(coalesce(ans.answer_text,'')));
   is_match:=norm_ans<>'' and exists(select 1 from unnest(q.accepted_answers) acc where public.normalize_arabic(btrim(acc))=norm_ans);
   if is_match then
    earned:=earned+q.points;
    if ans.id is not null then update public.assessment_answers set awarded_points=q.points,is_correct=true where id=ans.id; end if;
   elsif ans.id is not null then
    update public.assessment_answers set awarded_points=0,is_correct=false where id=ans.id;
   end if;
   continue;
  end if;
  select coalesce(array_agg(id order by id),'{}'::uuid[]) into correct_ids
   from public.assessment_options where question_id=q.id and is_correct;
  selected_count:=coalesce(cardinality(ans.selected_option_ids),0);
  correct_count:=coalesce((select count(*) from unnest(ans.selected_option_ids) x where x=any(correct_ids)),0);
  if cardinality(correct_ids)>0 and selected_count=cardinality(correct_ids) and correct_count=cardinality(correct_ids) then
   earned:=earned+q.points;
   if ans.id is not null then update public.assessment_answers set awarded_points=q.points,is_correct=true where id=ans.id; end if;
  elsif ans.id is not null then
   update public.assessment_answers set awarded_points=0,is_correct=false where id=ans.id;
  end if;
 end loop;
 update public.assessment_attempts set status=case when manual then 'submitted' else 'graded' end,
  submitted_at=now(),score=earned,max_score=total,
  passed=case when manual or total=0 then null else earned/total*100>=pass_value end
 where id=p_attempt;
 if not manual then
  insert into public.user_notifications(user_id,event_key,notification_type,title,body,href)
  values(auth.uid(),'exam-result:'||p_attempt::text,'assessment','صدور نتيجة الاختبار: '||left(exam.title,150),
   'حصلت على '||earned::text||' من '||total::text,'/assessments/'||exam.id::text||'/result?attempt='||p_attempt::text)
  on conflict(user_id,event_key) do nothing;
 else
  insert into public.user_notifications(user_id,event_key,notification_type,title,body,href)
  select ur.user_id,'grade-pending:'||p_attempt::text,'admin_alert','إجابة تحتاج تصحيحًا: '||left(exam.title,140),
   'سلّم طالب محاولة تحتوي على أسئلة مقالية أو قصيرة.','/assessments/'||exam.id::text
  from public.user_roles ur where ur.active and (ur.role='OWNER' or exists(select 1 from public.admin_role_permissions rp where rp.role_id=ur.role_id and rp.permission_key='assessments.manage'))
  on conflict(user_id,event_key) do nothing;
 end if;
 return query select earned,total,
  case when manual or total=0 then null else earned/total*100>=pass_value end,manual;
end $$;
revoke all on function public.submit_assessment_attempt(uuid) from public,anon;
grant execute on function public.submit_assessment_attempt(uuid) to authenticated;

create or replace function public.grade_short_answer(p_answer uuid,p_points numeric,p_feedback text default '')
returns table(attempt_id uuid,graded boolean,score numeric,max_score numeric,passed boolean)
language plpgsql security definer set search_path='' as $$
declare a public.assessment_answers%rowtype; q public.assessment_questions%rowtype;
 att public.assessment_attempts%rowtype; exam_title text;
 total numeric; earned numeric; pass_value numeric; still_pending boolean;
begin
 if not athari_private.admin_has_permission('assessments.manage') then raise exception 'Not authorized'; end if;
 select aa.* into a from public.assessment_answers aa
 join public.assessment_attempts at on at.id=aa.attempt_id
 where aa.id=p_answer and at.status='submitted' for update of aa;
 if not found then raise exception 'Submitted answer not found'; end if;
 select * into att from public.assessment_attempts where id=a.attempt_id;
 select * into q from public.assessment_questions where id=a.question_id;
 if q.question_type not in ('short_answer','essay') then raise exception 'Only short or essay answers can be manually graded'; end if;
 if p_points is null or p_points<0 or p_points>q.points then raise exception 'Invalid score'; end if;
 update public.assessment_answers set awarded_points=p_points,is_correct=(p_points=q.points),
  grader_feedback=left(coalesce(p_feedback,''),3000) where id=p_answer;
 select exists(select 1 from public.assessment_answers aa join public.assessment_questions qq on qq.id=aa.question_id
  where aa.attempt_id=a.attempt_id and qq.question_type in ('short_answer','essay')
    and length(trim(coalesce(aa.answer_text,'')))>0 and aa.awarded_points is null)
 into still_pending;
 select coalesce(sum(qq.points),0),coalesce(sum(coalesce(aa.awarded_points,0)),0)
 into total,earned from public.assessment_questions qq
 left join public.assessment_answers aa on aa.question_id=qq.id and aa.attempt_id=a.attempt_id
 where qq.assessment_id=att.assessment_id;
 select pass_mark,title into pass_value,exam_title from public.assessments where id=att.assessment_id;
 if not still_pending then
  update public.assessment_attempts set status='graded',score=earned,max_score=total,
   passed=(case when total=0 then false else earned/total*100 end)>=pass_value
  where id=a.attempt_id;
  insert into public.user_notifications(user_id,event_key,notification_type,title,body,href)
  values(att.user_id,'exam-graded:'||a.attempt_id::text,'assessment','تم اعتماد نتيجة اختبار: '||left(exam_title,140),
   'الدرجة النهائية: '||earned::text||' من '||total::text,'/assessments/'||att.assessment_id::text||'/result?attempt='||a.attempt_id::text)
  on conflict(user_id,event_key) do nothing;
 end if;
 return query select a.attempt_id,not still_pending,earned,total,
  case when still_pending then null else (case when total=0 then false else earned/total*100 end)>=pass_value end;
end $$;
revoke all on function public.grade_short_answer(uuid,numeric,text) from public,anon;
grant execute on function public.grade_short_answer(uuid,numeric,text) to authenticated;

create or replace function public.admin_assessment_question_analytics(p_assessment uuid)
returns table(question_id uuid,question_text text,question_type text,total_answers bigint,wrong_answers bigint,wrong_rate numeric)
language plpgsql stable security definer set search_path='' as $$
begin
 if not athari_private.admin_has_permission('assessments.manage') then raise exception 'Access denied'; end if;
 return query
 select q.id,q.question_text,q.question_type,
  count(aa.id) filter(where at.status in ('submitted','graded')),
  count(aa.id) filter(where at.status in ('submitted','graded') and aa.is_correct=false),
  case when count(aa.id) filter(where at.status in ('submitted','graded'))=0 then 0
   else round((count(aa.id) filter(where at.status in ('submitted','graded') and aa.is_correct=false))::numeric*100
    /count(aa.id) filter(where at.status in ('submitted','graded')),1)
  end
 from public.assessment_questions q
 left join public.assessment_answers aa on aa.question_id=q.id
 left join public.assessment_attempts at on at.id=aa.attempt_id
 where q.assessment_id=p_assessment
 group by q.id,q.question_text,q.question_type,q.display_order
 order by 6 desc,q.display_order;
end $$;
revoke all on function public.admin_assessment_question_analytics(uuid) from public,anon;
grant execute on function public.admin_assessment_question_analytics(uuid) to authenticated;

-- 6. Fatwa Inbox Workflow & Scholarly Approval
alter table public.fatwa_submissions
 add column if not exists reference_code text,
 add column if not exists title text not null default '',
 add column if not exists hide_name boolean not null default false,
 add column if not exists privacy_accepted boolean not null default true,
 add column if not exists attachment_id uuid references public.media_assets(id) on delete set null,
 add column if not exists assigned_to uuid references public.profiles(id) on delete set null,
 add column if not exists approved_by uuid references public.profiles(id) on delete set null,
 add column if not exists approved_at timestamptz,
 add column if not exists responder_name text not null default '',
 add column if not exists show_responder boolean not null default false,
 add column if not exists is_pinned boolean not null default false;

do $$
declare c_name text;
begin
 for c_name in
  select conname from pg_constraint
  where conrelid='public.fatwa_submissions'::regclass and contype='c'
    and pg_get_constraintdef(oid) like '%status%'
 loop
  execute format('alter table public.fatwa_submissions drop constraint %I', c_name);
 end loop;
 alter table public.fatwa_submissions add constraint fatwa_submissions_status_check
  check(status in ('pending','in_review','needs_info','draft_reply','pending_approval','answered','published','archived','rejected'));
end $$;

create unique index if not exists fatwa_submissions_ref_idx on public.fatwa_submissions(reference_code) where reference_code is not null;

create or replace function athari_private.assign_fatwa_reference()
returns trigger language plpgsql set search_path='' as $$
begin
 if new.reference_code is null or btrim(new.reference_code)='' then
  new.reference_code:='FAT-'||to_char(now(),'YYYY')||'-'||upper(substr(replace(gen_random_uuid()::text,'-',''),1,6));
 end if;
 return new;
end $$;
drop trigger if exists assign_fatwa_reference on public.fatwa_submissions;
create trigger assign_fatwa_reference before insert on public.fatwa_submissions
 for each row execute function athari_private.assign_fatwa_reference();
update public.fatwa_submissions set reference_code='FAT-'||to_char(created_at,'YYYY')||'-'||upper(substr(replace(id::text,'-',''),1,6)) where reference_code is null;

-- Require explicit scholarly approval (owner or fatwa_inbox.approve) before publishing
create or replace function public.publish_fatwa_submission(p_submission uuid,p_source text,p_reference text default null)
returns uuid language plpgsql security definer set search_path='' as $$
declare f public.fatwa_submissions%rowtype; content_id uuid; new_slug text;
begin
 if not (athari_private.is_owner() or athari_private.admin_has_permission('fatwa_inbox.approve')) then
  raise exception 'Scholarly approval permission required';
 end if;
 select * into f from public.fatwa_submissions where id=p_submission for update;
 if not found then raise exception 'Submission not found'; end if;
 if length(trim(coalesce(f.answer,'')))<10 then raise exception 'A reviewed answer is required'; end if;
 if length(trim(coalesce(p_source,'')))<2 or length(trim(p_source))>300 then raise exception 'A valid source is required'; end if;
 if f.published_content_id is not null then return f.published_content_id; end if;
 new_slug:='fatwa-'||replace(f.id::text,'-','');
 insert into public.content_items(kind,title,slug,summary,description,category_id,status,created_by,published_at)
 values('fatwa',left(coalesce(nullif(btrim(f.title),''),f.topic),500),new_slug,left(f.question,500),f.answer,f.category_id,'Published',auth.uid(),now())
 returning id into content_id;
 insert into public.fatwas(content_id,question,answer,source,reference,issued_on,is_pinned,responder_name,hide_requester_name)
 values(content_id,f.question,f.answer,trim(p_source),nullif(trim(coalesce(p_reference,'')),''),current_date,f.is_pinned,
  case when f.show_responder then coalesce(nullif(btrim(f.responder_name),''),'الشيخ إمام بن علي الأثري') else '' end,f.hide_name);
 update public.fatwa_submissions set status='published',answered_by=coalesce(answered_by,auth.uid()),
  approved_by=auth.uid(),approved_at=now(),answered_at=coalesce(answered_at,now()),published_content_id=content_id,updated_at=now()
 where id=p_submission;
 return content_id;
end $$;
revoke all on function public.publish_fatwa_submission(uuid,text,text) from public,anon;
grant execute on function public.publish_fatwa_submission(uuid,text,text) to authenticated;

-- Update fatwa submitter notification link to direct published fatwa when available
create or replace function athari_private.notify_fatwa_submitter()
returns trigger language plpgsql security definer set search_path='' as $$
declare target_href text;
begin
 if new.user_id is not null and new.status in ('answered','published')
    and (tg_op='INSERT' or old.status not in ('answered','published')) then
  target_href:=case when new.published_content_id is not null then '/fatwas/~'||new.published_content_id::text else '/account#fatwas' end;
  insert into public.user_notifications(user_id,event_key,notification_type,title,body,href)
  values(new.user_id,'fatwa-answer:'||new.id::text||':'||new.status,'fatwa',
   case when new.status='published' then 'تم اعتماد ونشر إجابة سؤالك الشرعي' else 'تم إعداد الرد على سؤالك الشرعي' end,
   coalesce(nullif(btrim(new.title),''),new.topic),target_href)
  on conflict(user_id,event_key) do nothing;
 end if;
 return new;
end $$;

-- 7. Community: Comments, Reports, and Personal Lesson Notes
create table if not exists public.content_comments(
 id uuid primary key default gen_random_uuid(),
 content_id uuid not null references public.content_items(id) on delete cascade,
 user_id uuid not null references public.profiles(id) on delete cascade,
 body text not null check(length(btrim(body)) between 2 and 2000),
 status text not null default 'pending' check(status in ('pending','approved','rejected','hidden')),
 reviewed_by uuid references public.profiles(id) on delete set null,
 created_at timestamptz not null default now()
);
create index if not exists content_comments_content_idx on public.content_comments(content_id,status,created_at desc);
alter table public.content_comments enable row level security;
revoke all on public.content_comments from public,anon,authenticated;
grant select,insert,update,delete on public.content_comments to authenticated;
drop policy if exists comments_read on public.content_comments;
create policy comments_read on public.content_comments for select to authenticated
 using(status='approved' or user_id=auth.uid() or athari_private.admin_has_permission('community.manage'));
drop policy if exists comments_insert on public.content_comments;
create policy comments_insert on public.content_comments for insert to authenticated
 with check(user_id=auth.uid() and status='pending' and exists(
  select 1 from public.content_items c where c.id=content_id and c.status='Published' and c.deleted_at is null and c.comments_enabled
 ));
drop policy if exists comments_admin_update on public.content_comments;
create policy comments_admin_update on public.content_comments for update to authenticated
 using(athari_private.admin_has_permission('community.manage'))
 with check(athari_private.admin_has_permission('community.manage'));
drop policy if exists comments_delete on public.content_comments;
create policy comments_delete on public.content_comments for delete to authenticated
 using(user_id=auth.uid() or athari_private.admin_has_permission('community.manage'));

create table if not exists public.content_reports(
 id uuid primary key default gen_random_uuid(),
 reporter_id uuid references public.profiles(id) on delete set null,
 target_type text not null check(target_type in ('content','comment','lesson','fatwa','technical')),
 target_id uuid,
 reason text not null check(length(btrim(reason)) between 3 and 2000),
 status text not null default 'open' check(status in ('open','in_review','resolved','dismissed')),
 admin_note text not null default '',
 created_at timestamptz not null default now()
);
create index if not exists content_reports_status_idx on public.content_reports(status,created_at desc);
alter table public.content_reports enable row level security;
revoke all on public.content_reports from public,anon,authenticated;
grant select,insert,update on public.content_reports to authenticated;
drop policy if exists reports_insert on public.content_reports;
create policy reports_insert on public.content_reports for insert to authenticated
 with check(reporter_id is null or reporter_id=auth.uid());
drop policy if exists reports_read on public.content_reports;
create policy reports_read on public.content_reports for select to authenticated
 using(reporter_id=auth.uid() or athari_private.admin_has_permission('community.manage'));
drop policy if exists reports_admin_update on public.content_reports;
create policy reports_admin_update on public.content_reports for update to authenticated
 using(athari_private.admin_has_permission('community.manage'))
 with check(athari_private.admin_has_permission('community.manage'));

create table if not exists public.lesson_notes(
 id uuid primary key default gen_random_uuid(),
 user_id uuid not null references public.profiles(id) on delete cascade,
 content_id uuid references public.content_items(id) on delete cascade,
 course_lesson_id uuid references public.course_lessons(id) on delete cascade,
 timestamp_seconds integer check(timestamp_seconds is null or timestamp_seconds>=0),
 note_text text not null check(length(btrim(note_text)) between 1 and 4000),
 created_at timestamptz not null default now(),
 updated_at timestamptz not null default now(),
 check(content_id is not null or course_lesson_id is not null)
);
create index if not exists lesson_notes_user_idx on public.lesson_notes(user_id,created_at desc);
alter table public.lesson_notes enable row level security;
revoke all on public.lesson_notes from public,anon,authenticated;
grant select,insert,update,delete on public.lesson_notes to authenticated;
drop policy if exists lesson_notes_own on public.lesson_notes;
create policy lesson_notes_own on public.lesson_notes for all to authenticated
 using(user_id=auth.uid()) with check(user_id=auth.uid());

-- 8. Admin and Student Notification Triggers
create or replace function athari_private.notify_published_content()
returns trigger language plpgsql security definer set search_path='' as $$
declare section_path text;
begin
 if new.status<>'Published' or (tg_op='UPDATE' and old.status='Published') then return new; end if;
 section_path:=case new.kind
  when 'book' then 'books'
  when 'transcript' then 'transcripts'
  when 'audio' then 'audio'
  when 'video' then 'video'
  when 'fatwa' then 'fatwas'
  when 'clip' then 'clips'
  when 'article' then 'articles'
 end;
 insert into public.user_notifications(user_id,event_key,notification_type,title,body,href,content_id)
 select p.user_id,'content:'||new.id::text,'content',
  'مادة جديدة: '||left(new.title,190),left(coalesce(new.summary,''),500),
  '/'||section_path||'/'||new.slug,new.id
 from public.notification_preferences p
 where case new.kind
  when 'book' then p.new_books
  when 'transcript' then p.new_transcripts
  when 'audio' then p.new_audio
  when 'video' then p.new_video
  when 'fatwa' then p.new_fatwas
  when 'clip' then p.new_clips
  when 'article' then p.new_books
  else false
 end
 on conflict(user_id,event_key) do nothing;
 return new;
end $$;

create or replace function athari_private.notify_published_course()
returns trigger language plpgsql security definer set search_path='' as $$
begin
 if new.status<>'Published' or (tg_op='UPDATE' and old.status='Published') then return new; end if;
 insert into public.user_notifications(user_id,event_key,notification_type,title,body,href)
 select p.user_id,'course:'||new.id::text,'course',
  'دورة تعليمية جديدة: '||left(new.title,180),left(coalesce(new.description,''),400),
  '/courses/'||new.slug
 from public.notification_preferences p where p.new_courses
 on conflict(user_id,event_key) do nothing;
 return new;
end $$;
drop trigger if exists notify_published_course on public.courses;
create trigger notify_published_course after insert or update of status on public.courses
 for each row execute function athari_private.notify_published_course();

create or replace function athari_private.notify_published_assessment()
returns trigger language plpgsql security definer set search_path='' as $$
begin
 if new.status<>'Published' or (tg_op='UPDATE' and old.status='Published') then return new; end if;
 insert into public.user_notifications(user_id,event_key,notification_type,title,body,href)
 select p.user_id,'assessment:'||new.id::text,'assessment',
  'اختبار متاح الآن: '||left(new.title,180),left(coalesce(new.description,''),400),
  '/assessments/'||new.id::text
 from public.notification_preferences p where p.new_assessments
 on conflict(user_id,event_key) do nothing;
 return new;
end $$;
drop trigger if exists notify_published_assessment on public.assessments;
create trigger notify_published_assessment after insert or update of status on public.assessments
 for each row execute function athari_private.notify_published_assessment();

create or replace function athari_private.notify_admins_new_fatwa()
returns trigger language plpgsql security definer set search_path='' as $$
begin
 insert into public.user_notifications(user_id,event_key,notification_type,title,body,href)
 select ur.user_id,'admin-fatwa:'||new.id::text,'admin_alert',
  'سؤال فتوى جديد: '||left(coalesce(nullif(btrim(new.title),''),new.topic),170),
  left(new.question,300),'/fatwa-inbox'
 from public.user_roles ur
 where ur.active and (ur.role='OWNER' or exists(select 1 from public.admin_role_permissions rp where rp.role_id=ur.role_id and rp.permission_key='fatwa_inbox.manage'))
 on conflict(user_id,event_key) do nothing;
 return new;
end $$;
drop trigger if exists notify_admins_new_fatwa on public.fatwa_submissions;
create trigger notify_admins_new_fatwa after insert on public.fatwa_submissions
 for each row execute function athari_private.notify_admins_new_fatwa();

create or replace function athari_private.notify_admins_new_report()
returns trigger language plpgsql security definer set search_path='' as $$
begin
 insert into public.user_notifications(user_id,event_key,notification_type,title,body,href)
 select ur.user_id,'admin-report:'||new.id::text,'admin_alert',
  'بلاغ جديد ('||new.target_type||')',left(new.reason,300),'/community'
 from public.user_roles ur
 where ur.active and (ur.role='OWNER' or exists(select 1 from public.admin_role_permissions rp where rp.role_id=ur.role_id and rp.permission_key='community.manage'))
 on conflict(user_id,event_key) do nothing;
 return new;
end $$;
drop trigger if exists notify_admins_new_report on public.content_reports;
create trigger notify_admins_new_report after insert on public.content_reports
 for each row execute function athari_private.notify_admins_new_report();

-- 9. Update archive_asset and archive_search to cover articles, subtitles, course covers & attachments
create or replace function public.archive_asset(asset uuid)
returns table(provider text,bucket text,object_path text,mime_type text,size_bytes bigint,duration_seconds numeric,width integer,height integer)
language sql stable security definer set search_path='' as $$
 select m.provider,m.bucket,m.object_path,m.mime_type,m.size_bytes,m.duration_seconds,m.width,m.height
 from public.media_assets m
 where m.id=asset and m.status='Ready' and (
  (m.provider in ('supabase','r2') and m.mime_type in ('image/jpeg','image/png','image/webp') and exists(
   select 1 from public.site_settings s where s.is_public and
    ((s.key='site_identity' and m.id::text in (s.value->>'logo_id',s.value->>'hero_id'))
    or (s.key='scholar_profile' and m.id::text=s.value->>'portrait_id'))))
  or (athari_private.member_archive_access() and (
   exists(select 1 from public.content_items c where c.status='Published' and c.deleted_at is null
    and (c.published_at is null or c.published_at<=now())
    and (c.cover_id=m.id
     or exists(select 1 from public.audio_lessons a where a.content_id=c.id and a.asset_id=m.id)
     or exists(select 1 from public.video_lessons v where v.content_id=c.id and (v.asset_id=m.id or v.subtitle_asset_id=m.id))
     or exists(select 1 from public.books b where b.content_id=c.id and b.asset_id=m.id)
     or exists(select 1 from public.daawa_clips d where d.content_id=c.id and d.asset_id=m.id)
     or exists(select 1 from public.fatwas f where f.content_id=c.id and f.attachment_id=m.id)
     or exists(select 1 from public.transcripts t where t.content_id=c.id and (t.pdf_asset_id=m.id or t.audio_asset_id=m.id))))
   or exists(select 1 from public.scientific_series s where s.status='Published' and s.deleted_at is null and s.cover_id=m.id)
   or exists(select 1 from public.courses c where c.status='Published' and c.deleted_at is null and c.cover_id=m.id)
   or exists(select 1 from public.categories cat where cat.cover_id=m.id and m.mime_type in ('image/jpeg','image/png','image/webp'))
   or exists(select 1 from public.course_lessons l join public.course_sections s on s.id=l.section_id
    join public.courses c on c.id=s.course_id where (l.asset_id=m.id or l.attachment_id=m.id) and c.status='Published' and c.deleted_at is null
    and (c.access_level='account' or l.is_preview or exists(select 1 from public.course_enrollments e
     where e.course_id=c.id and e.user_id=auth.uid() and e.status in ('active','completed'))))
  ))
 )
$$;
revoke all on function public.archive_asset(uuid) from public,anon,authenticated;
grant execute on function public.archive_asset(uuid) to anon,authenticated;

create or replace function public.archive_search(
 q text,
 section text default null,
 category uuid default null,
 newest boolean default true,
 page_offset integer default 0,
 page_size integer default 12
) returns table(id uuid,kind text,title text,slug text,summary text,published_at timestamptz,score real)
language sql stable security invoker set search_path='' as $$
 with input as (
  select public.normalize_arabic(left(coalesce(q,''),200)) normalized
 ), tokens as (
  select distinct lexeme from input
  cross join lateral unnest(tsvector_to_array(to_tsvector('simple',normalized))) lexeme
  where length(lexeme)>1 and lexeme not in ('ما','هل','حكم','كيف','ماذا','عن','في','من','على','علي','هو','هي','هذا','هذه','ذلك','الشيخ','سؤال','فتوي','الفتوي','فتوى','الفتوى')
 ), queries as (
  select normalized,
   plainto_tsquery('simple',normalized) exact_query,
   coalesce((select to_tsquery('simple',string_agg(quote_literal(lexeme),' | ')) from tokens),
    plainto_tsquery('simple','')) broad_query
  from input
 ), entries as (
  select c.id,c.kind::text kind,c.title,c.slug,c.summary,c.published_at,c.category_id,
   coalesce(b.display_order,0) display_order,
   setweight(to_tsvector('simple',public.normalize_arabic(c.title)),'A')
   || setweight(to_tsvector('simple',public.normalize_arabic(concat_ws(' ',
    cat.name,b.author,b.editor,b.publisher,b.source,ar.author,ar.source
   ))),'B')
   || setweight(to_tsvector('simple',public.normalize_arabic(concat_ws(' ',
    c.summary,c.description,t.body,f.question,f.answer,b.searchable_text,ar.body,
    (select string_agg(g.name,' ') from public.content_tags ct join public.tags g on g.id=ct.tag_id where ct.content_id=c.id),
    (select string_agg(s.title,' ') from public.episode_content ec
     join public.series_episodes e on e.id=ec.episode_id
     join public.scientific_series s on s.id=e.series_id
     where ec.content_id=c.id and s.status='Published' and s.deleted_at is null)
   ))),'C') doc
  from public.content_items c
  left join public.categories cat on cat.id=c.category_id
  left join public.transcripts t on t.content_id=c.id
  left join public.fatwas f on f.content_id=c.id
  left join public.books b on b.content_id=c.id
  left join public.articles ar on ar.content_id=c.id
  where c.status='Published' and c.deleted_at is null
   and (c.published_at is null or c.published_at<=now())
  union all
  select s.id,'series',s.title,s.slug,s.description,s.created_at,s.category_id,0::integer,
   setweight(to_tsvector('simple',public.normalize_arabic(s.title)),'A')
   || setweight(to_tsvector('simple',public.normalize_arabic(cat.name||' '||s.description)),'B')
  from public.scientific_series s
  left join public.categories cat on cat.id=s.category_id
  where s.status='Published' and s.deleted_at is null
 ), ranked as (
  select e.*,(
   case when public.normalize_arabic(e.title)=queries.normalized then 10 else 0 end
   + ts_rank(e.doc,queries.exact_query)*4
   + ts_rank(e.doc,queries.broad_query)
  )::real relevance
  from entries e cross join queries
  where trim(coalesce(queries.normalized,''))=''
   or e.doc @@ queries.exact_query or e.doc @@ queries.broad_query
 )
 select r.id,r.kind,r.title,r.slug,r.summary,r.published_at,r.relevance
 from ranked r cross join queries
 where athari_private.member_archive_access()
  and (section is null or r.kind=section or (section='library' and r.kind in ('book','transcript','article')))
  and (category is null or r.category_id=category)
 order by case when not newest then r.relevance end desc nulls last,
  case when section='book' then r.display_order end asc nulls last,
  r.published_at desc nulls last,r.id
 limit greatest(1,least(coalesce(page_size,12),50))
 offset greatest(0,least(coalesce(page_offset,0),100000));
$$;
revoke all on function public.archive_search(text,text,uuid,boolean,integer,integer) from public,anon;
grant execute on function public.archive_search(text,text,uuid,boolean,integer,integer) to authenticated;

notify pgrst,'reload schema';
commit;
