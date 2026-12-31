-- Additive revision of the existing assessment engine. Run before new app.
begin;
alter table public.courses add column if not exists featured boolean not null default false;
alter table public.course_assessments alter column course_id drop not null;
alter table public.course_assessments add column if not exists cover_id uuid references public.media_assets(id);
alter table public.course_assessments add column if not exists grading_mode text not null default 'hybrid' check(grading_mode in ('auto','hybrid','manual'));
alter table public.course_assessments add column if not exists results_at timestamptz;
alter table public.course_assessments add column if not exists audience_mode text not null default 'all' check(audience_mode in ('all','selected'));
alter table public.course_assessments add column if not exists allow_finish boolean not null default false;
alter table public.course_assessments add column if not exists is_required boolean not null default false;
alter table public.course_assessments add column if not exists show_answers boolean not null default true;
alter table public.course_assessments add column if not exists show_explanations boolean not null default false;
alter table public.course_assessments add column if not exists show_pass boolean not null default true;
alter table public.course_assessments add column if not exists show_rank boolean not null default false;
alter table public.course_assessments add column if not exists published_at timestamptz;
alter table public.course_assessments add column if not exists hidden_at timestamptz;
alter table public.course_assessments drop constraint course_assessments_status_check;
alter table public.course_assessments add constraint course_assessments_status_check check(status in ('draft','scheduled','published','paused','ended','archived'));
alter table public.course_assessments drop constraint course_assessments_result_policy_check;
alter table public.course_assessments add constraint course_assessments_result_policy_check check(result_policy in ('immediate','after_close','manual','scheduled','hidden'));
alter table public.course_assessments add constraint assessment_scheduled_result check(result_policy<>'scheduled' or results_at is not null);
alter table public.course_assessments add constraint assessment_standalone_scope check(course_id is not null or (section_id is null and lesson_id is null and not is_final));
alter table public.course_assessments add constraint assessment_publication_window check(published_at is null or hidden_at is null or published_at<hidden_at);
alter table public.assessment_questions add column if not exists image_id uuid references public.media_assets(id);
alter table public.assessment_questions add column if not exists explanation text not null default '' check(length(explanation)<=10000);
alter table public.assessment_questions add column if not exists partial_credit boolean not null default false;
alter table public.assessment_questions add column if not exists manual_grade boolean not null default false;
alter table public.assessment_attempts add column if not exists definition_snapshot jsonb not null default '{}'::jsonb;
alter table public.assessment_attempts add column if not exists released_at timestamptz;
create table public.assessment_audience(
 assessment_id uuid not null references public.course_assessments(id),
 user_id uuid not null references public.profiles(id),
 created_at timestamptz not null default now(), primary key(assessment_id,user_id)
);
alter table public.assessment_audience enable row level security;
revoke all on public.assessment_audience from public,anon,authenticated;
grant select,insert,delete on public.assessment_audience to authenticated;
create policy exam_audience_manage on public.assessment_audience for all to authenticated using(athari_private.course_staff('assessments.manage')) with check(athari_private.course_staff('assessments.manage'));
create index assessment_audience_user_idx on public.assessment_audience(user_id,assessment_id);
create index assessment_publication_idx on public.course_assessments(status,published_at,starts_at,ends_at);
create index assessment_results_reporting_idx on public.assessment_attempts(assessment_id,submitted_at,status);
create index assessment_questions_image_idx on public.assessment_questions(image_id) where image_id is not null;
create index assessment_cover_idx on public.course_assessments(cover_id) where cover_id is not null;
-- Snapshot only non-sensitive settings. Answer keys remain separate and locked
-- after attempts begin; no answer key is copied to the reporting-readable table.
update public.assessment_attempts x set definition_snapshot=to_jsonb(a)
from public.course_assessments a where a.id=x.assessment_id and x.definition_snapshot='{}'::jsonb;
create or replace function athari_private.exam_member(p_assessment uuid) returns boolean
language sql stable security definer set search_path='' as $$
 select athari_private.member_active((select auth.uid())) and exists(select 1 from public.profiles p where p.id=(select auth.uid()) and (not p.privacy_required or p.privacy_accepted_at is not null)) and exists(
 select 1 from public.course_assessments a where a.id=p_assessment
 and (a.course_id is null or athari_private.course_member(a.course_id))
 and (a.audience_mode='all' or exists(select 1 from public.assessment_audience u where u.assessment_id=a.id and u.user_id=(select auth.uid()))
 or exists(select 1 from public.assessment_attempts x where x.assessment_id=a.id and x.user_id=(select auth.uid())))
 )
$$;
create or replace function athari_private.assessment_available(p_assessment uuid) returns boolean
language sql stable security definer set search_path='' as $$
 select exists(select 1 from public.course_assessments a left join public.courses c on c.id=a.course_id
 where a.id=p_assessment and a.status in ('published','scheduled')
 and (a.status='published' or a.published_at is not null) and (a.published_at is null or a.published_at<=now())
 and (a.hidden_at is null or a.hidden_at>now())
 and (a.course_id is null or c.status in ('ongoing','completed','archived') and (c.starts_at is null or c.starts_at<=now()))
 and athari_private.exam_member(a.id)
 and (a.audience_mode='all' or exists(select 1 from public.assessment_audience u where u.assessment_id=a.id and u.user_id=(select auth.uid())))
 and (a.section_id is null or athari_private.course_section_access(a.section_id))
 and (a.lesson_id is null or athari_private.course_lesson_access(a.lesson_id))
 and (a.starts_at is null or a.starts_at<=clock_timestamp()) and (a.ends_at is null or a.ends_at>clock_timestamp()))
$$;
create or replace function athari_private.guard_assessment_definition() returns trigger
language plpgsql security definer set search_path='' as $$
begin
 if new.section_id is not null and not exists(select 1 from public.course_sections where id=new.section_id and course_id=new.course_id) then raise exception 'Invalid section';end if;
 if new.lesson_id is not null and not exists(select 1 from public.course_lessons where id=new.lesson_id and course_id=new.course_id and (new.section_id is null or section_id=new.section_id)) then raise exception 'Invalid lesson';end if;
 if new.cover_id is not null and not athari_private.course_asset_valid(new.cover_id,'image',false) then raise exception 'Invalid cover';end if;
 if new.status in ('published','scheduled') and not exists(select 1 from public.assessment_questions q join public.assessment_question_keys k on k.question_id=q.id where q.assessment_id=new.id) then raise exception 'Questions required';end if;
 if new.status='scheduled' and new.published_at is null then raise exception 'Publication time required';end if;
 if new.status in ('published','scheduled') and new.grading_mode='auto' and exists(select 1 from public.assessment_questions q where q.assessment_id=new.id and (q.kind='essay' or q.manual_grade)) then raise exception 'Manual questions require hybrid/manual mode';end if;
 if tg_op='UPDATE' and exists(select 1 from public.assessment_attempts where assessment_id=new.id) and
 (new.course_id,new.section_id,new.lesson_id) is distinct from (old.course_id,old.section_id,old.lesson_id) then raise exception 'Historical course linkage locked';end if;
 return new;
end $$;
create or replace function athari_private.assessment_result_visible(x public.assessment_attempts,a public.course_assessments) returns boolean
language sql stable set search_path='' as $$
 select x.status in ('graded','approved') and (x.released_at is not null or case coalesce(x.definition_snapshot->>'result_policy',a.result_policy)
 when 'immediate' then true
 when 'after_close' then coalesce((x.definition_snapshot->>'ends_at')::timestamptz,a.ends_at)<=clock_timestamp()
 when 'manual' then x.approved_at is not null
 when 'scheduled' then (x.definition_snapshot->>'results_at')::timestamptz<=clock_timestamp()
 else false end)
$$;
-- Extra question details are written through the existing validated question
-- routine and remain immutable after the first attempt.
create function public.save_assessment_question_pro(p_id uuid,p_assessment uuid,p_kind text,p_prompt text,p_points numeric,p_position int,p_choices jsonb,p_correct jsonb,p_explanation text,p_partial boolean,p_manual boolean,p_image uuid) returns uuid
language plpgsql security definer set search_path='' as $$
declare qid uuid;
begin
 if not athari_private.course_staff('assessments.manage') or length(coalesce(p_explanation,''))>10000 or p_position not between 1 and 10000 or (p_partial and p_kind<>'multiple') then raise exception 'Invalid question';end if;
 if not exists(select 1 from public.course_assessments where id=p_assessment and status='draft') then raise exception 'Edit draft questions only';end if;
 if p_image is not null and not athari_private.course_asset_valid(p_image,'image',true) then raise exception 'Invalid question image';end if;
 if coalesce(p_manual,false) and p_kind='short' and jsonb_array_length(p_correct)=0 then
 qid:=public.save_assessment_question(p_id,p_assessment,'essay',p_prompt,p_points,p_position,'[]','[]');
 update public.assessment_questions set kind='short' where id=qid;
 else qid:=public.save_assessment_question(p_id,p_assessment,p_kind,p_prompt,p_points,p_position,p_choices,p_correct);end if;
 update public.assessment_questions set explanation=coalesce(p_explanation,''),partial_credit=coalesce(p_partial,false),manual_grade=coalesce(p_manual,false),image_id=p_image where id=qid;
 return qid;
end $$;
create function public.manage_assessment_question(p_assessment uuid,p_question uuid,p_action text) returns uuid
language plpgsql security definer set search_path='' as $$
declare q public.assessment_questions;key jsonb;new_id uuid;pos int;
begin
 if not athari_private.course_staff('assessments.manage') or p_action not in ('copy','delete') then raise exception 'Access denied';end if;
 perform 1 from public.course_assessments where id=p_assessment and status='draft' for update;
 if not found or exists(select 1 from public.assessment_attempts where assessment_id=p_assessment) then raise exception 'Questions locked';end if;
 select * into q from public.assessment_questions where id=p_question and assessment_id=p_assessment;if not found then raise exception 'Invalid question';end if;
 if p_action='delete' then delete from public.assessment_question_keys where question_id=q.id;delete from public.assessment_questions where id=q.id;return q.id;end if;
 select correct into key from public.assessment_question_keys where question_id=q.id;
 select coalesce(max(position),0)+1 into pos from public.assessment_questions where assessment_id=p_assessment;
 new_id:=public.save_assessment_question_pro(null,p_assessment,q.kind,q.prompt,q.points,pos,q.choices,key,q.explanation,q.partial_credit,q.manual_grade,q.image_id);
 return new_id;
end $$;
create function public.reorder_assessment_questions(p_assessment uuid,p_ids uuid[]) returns void
language plpgsql security definer set search_path='' as $$
begin
 if not athari_private.course_staff('assessments.manage') or cardinality(p_ids)>1000 then raise exception 'Access denied';end if;
 perform 1 from public.course_assessments where id=p_assessment and status='draft' for update;
 if not found or exists(select 1 from public.assessment_attempts where assessment_id=p_assessment) then raise exception 'Questions locked';end if;
 if cardinality(p_ids)<>(select count(*) from public.assessment_questions where assessment_id=p_assessment)
 or cardinality(p_ids)<>(select count(distinct x) from unnest(p_ids) x)
 or exists(select 1 from unnest(p_ids) x where not exists(select 1 from public.assessment_questions q where q.id=x and q.assessment_id=p_assessment)) then raise exception 'Invalid order';end if;
 -- Existing unique position constraint is nondeferrable.
 update public.assessment_questions set position=position+1000000 where assessment_id=p_assessment;
 update public.assessment_questions q set position=o.pos from unnest(p_ids) with ordinality o(id,pos) where q.id=o.id and q.assessment_id=p_assessment;
end $$;
create function public.clone_assessment(p_assessment uuid) returns uuid
language plpgsql security definer set search_path='' as $$
declare src public.course_assessments;dest uuid;q record;
begin
 if not athari_private.course_staff('assessments.manage') then raise exception 'Access denied';end if;
 select * into src from public.course_assessments where id=p_assessment for share;if not found then raise exception 'Missing assessment';end if;
 insert into public.course_assessments(course_id,section_id,lesson_id,title,description,instructions,status,duration_minutes,pass_percent,max_attempts,shuffle_questions,shuffle_choices,allow_review,result_policy,correct_policy,grading_mode,show_answers,show_explanations,show_pass,show_rank,cover_id,allow_finish)
 values(src.course_id,src.section_id,src.lesson_id,left(src.title||' — نسخة جديدة',250),src.description,src.instructions,'draft',src.duration_minutes,src.pass_percent,src.max_attempts,src.shuffle_questions,src.shuffle_choices,src.allow_review,'immediate','never',src.grading_mode,src.show_answers,src.show_explanations,src.show_pass,src.show_rank,src.cover_id,src.allow_finish) returning id into dest;
 for q in select a.*,k.correct from public.assessment_questions a join public.assessment_question_keys k on k.question_id=a.id where a.assessment_id=src.id order by a.position loop
 perform public.save_assessment_question_pro(null,dest,q.kind,q.prompt,q.points,q.position,q.choices,q.correct,q.explanation,q.partial_credit,q.manual_grade,q.image_id);end loop;
 return dest;
end $$;
create function public.assessment_audience_candidates(p_query text default '',p_offset int default 0)
returns table(id uuid,display_name text)
language sql stable security definer set search_path='' as $$
 select p.id,p.display_name from public.profiles p where athari_private.course_staff('assessments.manage')
 and athari_private.member_active(p.id) and not exists(select 1 from public.user_roles ur where ur.user_id=p.id)
 and (btrim(coalesce(p_query,''))='' or p.display_name ilike '%'||left(btrim(p_query),120)||'%')
 order by p.display_name,p.id limit 50 offset greatest(0,least(100000,p_offset))
$$;
-- Public catalog exposes only safe metadata. No key/options/answers are exposed.
create function public.public_exam_catalog(p_query text default '',p_offset int default 0)
returns table(id uuid,title text,description text,course_title text,starts_at timestamptz,ends_at timestamptz,duration_minutes int,max_attempts int,question_count bigint,total_points numeric,available boolean,has_cover boolean)
language sql stable security definer set search_path='' as $$
 select a.id,a.title,a.description,c.title,a.starts_at,a.ends_at,a.duration_minutes,a.max_attempts,
 (select count(*) from public.assessment_questions q where q.assessment_id=a.id),
 (select coalesce(sum(q.points),0) from public.assessment_questions q where q.assessment_id=a.id),
 athari_private.assessment_available(a.id),a.cover_id is not null
 from public.course_assessments a left join public.courses c on c.id=a.course_id
 where a.status in ('published','scheduled') and (a.status='published' or a.published_at is not null and a.published_at<=now())
 and (a.published_at is null or a.published_at<=now()) and (a.hidden_at is null or a.hidden_at>now())
 and (a.course_id is null or c.status<>'draft') and (a.audience_mode='all' or athari_private.exam_member(a.id))
 and (btrim(coalesce(p_query,''))='' or a.title ilike '%'||left(btrim(p_query),150)||'%')
 order by a.created_at desc,a.id limit 25 offset greatest(0,least(100000,p_offset))
$$;
-- Non-destructive role template; no account receives this role automatically.
insert into public.admin_roles(slug,name,description,assignable)
values('education_manager','مسؤول الاختبارات والدورات','إدارة التعليم والاختبارات والشهادات دون إعدادات النظام أو صلاحيات المالك.',true)
on conflict(slug) do nothing;
insert into public.admin_role_permissions(role_id,permission_key)
select r.id,p.key from public.admin_roles r cross join (values('dashboard.view'),('courses.manage'),('courses.enrollments'),('courses.students'),('courses.reports'),('assessments.manage'),('certificates.manage')) p(key)
where r.slug='education_manager' on conflict do nothing;
revoke all on function athari_private.exam_member(uuid) from public,anon,authenticated;
revoke all on function public.save_assessment_question_pro(uuid,uuid,text,text,numeric,int,jsonb,jsonb,text,boolean,boolean,uuid),public.manage_assessment_question(uuid,uuid,text),public.reorder_assessment_questions(uuid,uuid[]),public.clone_assessment(uuid),public.assessment_audience_candidates(text,int),public.public_exam_catalog(text,int) from public,anon,authenticated;
grant execute on function public.save_assessment_question_pro(uuid,uuid,text,text,numeric,int,jsonb,jsonb,text,boolean,boolean,uuid),public.manage_assessment_question(uuid,uuid,text),public.reorder_assessment_questions(uuid,uuid[]),public.clone_assessment(uuid),public.assessment_audience_candidates(text,int) to authenticated;
grant execute on function public.public_exam_catalog(text,int) to anon,authenticated;

create or replace function public.start_assessment(p_assessment uuid) returns uuid
language plpgsql security definer set search_path='' as $$
declare a public.course_assessments;x public.assessment_attempts;uid uuid:=(select auth.uid());ids uuid[];ordered jsonb;total numeric;num int;rid uuid;now_at timestamptz:=clock_timestamp();
begin
 if uid is null or not athari_private.exam_member(p_assessment) then raise exception 'Assessment unavailable';end if;
 perform pg_advisory_xact_lock(hashtextextended(uid::text||p_assessment::text,33));
 select * into a from public.course_assessments where id=p_assessment for share;
 select * into x from public.assessment_attempts where assessment_id=p_assessment and user_id=uid and status='in_progress' for update;
 if found then if x.deadline>now_at then return x.id;else perform athari_private.finalize_assessment(x.id);end if;end if;
 if not athari_private.assessment_available(p_assessment) then raise exception 'Assessment unavailable';end if;
 now_at:=clock_timestamp();
 select count(*)+1 into num from public.assessment_attempts where assessment_id=p_assessment and user_id=uid;
 if num>a.max_attempts then raise exception 'No attempts remaining';end if;
 select array_agg(q.id order by case when a.shuffle_questions then random() else q.position::double precision end),sum(q.points) into ids,total from public.assessment_questions q join public.assessment_question_keys k on k.question_id=q.id where q.assessment_id=a.id;
 if ids is null or total<=0 then raise exception 'No questions';end if;
 select coalesce(jsonb_object_agg(q.id::text,(select coalesce(jsonb_agg(choice order by case when a.shuffle_choices then random() else ord::double precision end),'[]'::jsonb) from jsonb_array_elements(q.choices) with ordinality j(choice,ord))),'{}'::jsonb) into ordered from public.assessment_questions q where q.id=any(ids);
 insert into public.assessment_attempts(assessment_id,user_id,attempt_no,started_at,deadline,question_order,choice_order,total_points,definition_snapshot)
 values(a.id,uid,num,now_at,case when a.allow_finish then now_at+make_interval(mins=>a.duration_minutes) else least(now_at+make_interval(mins=>a.duration_minutes),coalesce(a.ends_at,'infinity'::timestamptz)) end,ids,ordered,total,to_jsonb(a)) returning id into rid;
 return rid;
end $$;

CREATE OR REPLACE FUNCTION public.save_assessment_answer(p_attempt uuid, p_question uuid, p_answer jsonb)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare x public.assessment_attempts;q public.assessment_questions; a public.course_assessments;
begin
 select * into x from public.assessment_attempts where id=p_attempt and user_id=(select auth.uid()) for update;
 if not found or x.status<>'in_progress' or x.deadline<=clock_timestamp() or not p_question=any(x.question_order) then raise exception 'Attempt closed';end if;
 select * into a from public.course_assessments where id=x.assessment_id;
 if not athari_private.exam_member(a.id) then raise exception 'Access denied';end if;
 select * into q from public.assessment_questions where id=p_question and assessment_id=x.assessment_id;
 if not found or octet_length(coalesce(p_answer::text,''))>60000 then raise exception 'Invalid answer';end if;
 if p_answer='[]'::jsonb or (jsonb_typeof(p_answer)='string' and btrim(p_answer#>>'{}')='') then p_answer:=null;end if;
 if p_answer is not null and p_answer<>'null'::jsonb then
  if q.kind='multiple' then
   if jsonb_typeof(p_answer)<>'array' or jsonb_array_length(p_answer)>20 or jsonb_array_length(p_answer)<>(select count(distinct val) from jsonb_array_elements_text(p_answer) val) or exists(select 1 from jsonb_array_elements_text(p_answer) v where not exists(select 1 from jsonb_array_elements(q.choices) c where c->>'id'=v)) then raise exception 'Invalid choices';end if;
  elsif q.kind in ('single','true_false') then
   if jsonb_typeof(p_answer)<>'string' or not exists(select 1 from jsonb_array_elements(q.choices) c where c->>'id'=p_answer#>>'{}') then raise exception 'Invalid choice';end if;
  elsif jsonb_typeof(p_answer)<>'string' then raise exception 'Invalid text answer';end if;
 end if;
 insert into public.assessment_answers(attempt_id,question_id,answer) values(x.id,q.id,p_answer) on conflict(attempt_id,question_id) do update set answer=excluded.answer,updated_at=clock_timestamp();
end $function$;

create or replace function athari_private.finalize_assessment(p_attempt uuid) returns void
language plpgsql security definer set search_path='' as $$
declare x public.assessment_attempts; q record; answer_value jsonb; mark numeric; needs_review boolean:=false; total numeric:=0; pct numeric; pass_mark numeric;
begin
 select * into x from public.assessment_attempts where id=p_attempt for update;
 if not found or x.status<>'in_progress' then return;end if;
 for q in select a.id,a.kind,a.points,a.partial_credit,a.manual_grade,k.correct from public.assessment_questions a join public.assessment_question_keys k on k.question_id=a.id where a.id=any(x.question_order) loop
  select answer into answer_value from public.assessment_answers where attempt_id=x.id and question_id=q.id;
  mark:=0;
  if x.definition_snapshot->>'grading_mode'='manual' or q.manual_grade or q.kind='essay' then mark:=null;needs_review:=true;
  elsif answer_value is not null and answer_value<>'null'::jsonb then
   case q.kind
    when 'essay' then mark:=null;needs_review:=true;
    when 'multiple' then if jsonb_typeof(answer_value)='array' then
      if answer_value @> q.correct and q.correct @> answer_value then mark:=q.points;
      elsif q.partial_credit then mark:=round(q.points*greatest(0.0,
        ((select count(*) from jsonb_array_elements_text(q.correct) v where answer_value ? v)::numeric/nullif(jsonb_array_length(q.correct),0))
        -((select count(*) from jsonb_array_elements_text(answer_value) v where not q.correct ? v)::numeric/nullif(greatest(1,jsonb_array_length(answer_value)),0))),2);end if;
    end if;
    when 'short' then if exists(select 1 from jsonb_array_elements_text(q.correct) k where lower(btrim(k))=lower(btrim(answer_value#>>'{}'))) then mark:=q.points;end if;
    else if q.correct->0=answer_value then mark:=q.points;end if;
   end case;
  end if;
  insert into public.assessment_answers(attempt_id,question_id,answer,score) values(x.id,q.id,answer_value,mark)
  on conflict(attempt_id,question_id) do update set score=excluded.score,updated_at=clock_timestamp();
  total:=total+coalesce(mark,0);
 end loop;
 pct:=round(total*100/nullif(x.total_points,0),2);select coalesce((x.definition_snapshot->>'pass_percent')::numeric,pass_percent) into pass_mark from public.course_assessments where id=x.assessment_id;
 update public.assessment_attempts set submitted_at=least(clock_timestamp(),x.deadline),status=case when needs_review then 'pending_review' else 'graded' end,score=total,percent=pct,passed=case when needs_review then null else pct>=pass_mark end where id=x.id;
end $$;

create or replace function public.student_assessments(p_course uuid default null) returns jsonb
language plpgsql security definer set search_path='' as $$
declare r record;
begin
 if not athari_private.member_active((select auth.uid())) then raise exception 'Access denied';end if;
 for r in select x.id from public.assessment_attempts x where x.user_id=(select auth.uid()) and x.status='in_progress' and x.deadline<=clock_timestamp() loop perform athari_private.finalize_assessment(r.id);end loop;
 return coalesce((select jsonb_agg(jsonb_build_object('id',a.id,'course_id',a.course_id,'course_slug',c.slug,'course_title',coalesce(c.title,'اختبار مستقل'),'title',a.title,'description',a.description,'instructions',a.instructions,'duration_minutes',a.duration_minutes,'starts_at',a.starts_at,'ends_at',a.ends_at,'max_attempts',a.max_attempts,'used_attempts',(select count(*) from public.assessment_attempts x where x.assessment_id=a.id and x.user_id=(select auth.uid())),'available',athari_private.assessment_available(a.id),'attempts',(select coalesce(jsonb_agg(jsonb_build_object('id',x.id,'attempt_no',x.attempt_no,'status',x.status,'deadline',x.deadline,'score',case when athari_private.assessment_result_visible(x,a) then x.score end,'percent',case when athari_private.assessment_result_visible(x,a) then x.percent end,'passed',case when athari_private.assessment_result_visible(x,a) and coalesce((x.definition_snapshot->>'show_pass')::boolean,a.show_pass) then x.passed end) order by x.attempt_no desc),'[]'::jsonb) from public.assessment_attempts x where x.assessment_id=a.id and x.user_id=(select auth.uid()))) order by a.created_at desc) from public.course_assessments a left join public.courses c on c.id=a.course_id where (a.status in ('published','scheduled') and (a.published_at is null or a.published_at<=now()) and (a.hidden_at is null or a.hidden_at>now()) or exists(select 1 from public.assessment_attempts x where x.assessment_id=a.id and x.user_id=(select auth.uid()))) and (p_course is null or a.course_id=p_course) and athari_private.exam_member(a.id)), '[]'::jsonb);
end $$;

CREATE OR REPLACE FUNCTION public.assessment_attempt_view(p_attempt uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare x public.assessment_attempts;a public.course_assessments;visible boolean; show_keys boolean; qlist jsonb;
begin
 select * into x from public.assessment_attempts where id=p_attempt and user_id=(select auth.uid());
 if not found then raise exception 'Access denied';end if;
 select * into a from public.course_assessments where id=x.assessment_id;
 if not athari_private.exam_member(a.id) then raise exception 'Access denied';end if;
 if x.status='in_progress' and x.deadline<=clock_timestamp() then perform athari_private.finalize_assessment(x.id);select * into x from public.assessment_attempts where id=p_attempt;end if;
 visible:=athari_private.assessment_result_visible(x,a);show_keys:=visible and coalesce((x.definition_snapshot->>'allow_review')::boolean,a.allow_review) and (coalesce(x.definition_snapshot->>'correct_policy',a.correct_policy)='after_result' or (coalesce(x.definition_snapshot->>'correct_policy',a.correct_policy)='after_close' and coalesce((x.definition_snapshot->>'ends_at')::timestamptz,a.ends_at)<=clock_timestamp()));
 if x.status='in_progress' or (visible and coalesce((x.definition_snapshot->>'allow_review')::boolean,a.allow_review)) then
 select coalesce(jsonb_agg(jsonb_build_object('id',q.id,'prompt',q.prompt,'kind',q.kind,'points',q.points,'choices',x.choice_order->q.id::text,'answer',case when x.status='in_progress' or coalesce((x.definition_snapshot->>'show_answers')::boolean,true) then ans.answer end,'explanation',case when show_keys and coalesce((x.definition_snapshot->>'show_explanations')::boolean,false) then q.explanation end,'image',q.image_id is not null,'score',case when visible then ans.score end,'note',case when visible then ans.grader_note end,'correct',case when show_keys then k.correct end) order by o.ordinality),'[]'::jsonb) into qlist
 from unnest(x.question_order) with ordinality o(id,ordinality) join public.assessment_questions q on q.id=o.id join public.assessment_question_keys k on k.question_id=q.id left join public.assessment_answers ans on ans.attempt_id=x.id and ans.question_id=q.id;
 else qlist:='[]'::jsonb;end if;
 return jsonb_build_object('id',x.id,'title',coalesce(x.definition_snapshot->>'title',a.title),'assessment_id',a.id,'course_id',a.course_id,'status',x.status,'deadline',x.deadline,'started_at',x.started_at,'submitted_at',x.submitted_at,'server_now',clock_timestamp(),'attempt_no',x.attempt_no,'total_points',x.total_points,'visible',visible,'score',case when visible then x.score end,'percent',case when visible then x.percent end,'passed',case when visible and coalesce((x.definition_snapshot->>'show_pass')::boolean,true) then x.passed end,'show_answers',coalesce((x.definition_snapshot->>'show_answers')::boolean,true),'rank',case when visible and coalesce((x.definition_snapshot->>'show_rank')::boolean,false) then (select 1+count(*) from (select max(y.percent) as best from public.assessment_attempts y where y.assessment_id=x.assessment_id and athari_private.assessment_result_visible(y,a) group by y.user_id) r where r.best>x.percent) end,'duration_seconds',case when x.submitted_at is not null then greatest(0,extract(epoch from x.submitted_at-x.started_at)::int) end,'correct_count',case when visible then (select count(*) from public.assessment_answers ans join public.assessment_questions q on q.id=ans.question_id where ans.attempt_id=x.id and ans.answer is not null and ans.answer<>'null'::jsonb and ans.score=q.points) end,'wrong_count',case when visible then (select count(*) from public.assessment_answers ans join public.assessment_questions q on q.id=ans.question_id where ans.attempt_id=x.id and ans.answer is not null and ans.answer<>'null'::jsonb and ans.score<q.points) end,'unanswered_count',case when visible then (select count(*) from public.assessment_answers ans where ans.attempt_id=x.id and (ans.answer is null or ans.answer='null'::jsonb)) end,'questions',qlist);
end $function$;

create or replace function public.grade_assessment_answer(p_attempt uuid,p_question uuid,p_score numeric,p_note text default '') returns void
language plpgsql security definer set search_path='' as $$
declare x public.assessment_attempts;q public.assessment_questions;oldmark numeric;total numeric;pct numeric;passmark numeric;pending boolean;
begin
 if not athari_private.course_staff('assessments.manage') or p_score is null or p_score<0 or length(coalesce(p_note,''))>2000 then raise exception 'Access denied';end if;
 select * into x from public.assessment_attempts where id=p_attempt and status<>'in_progress' for update;
 if not found or not p_question=any(x.question_order) then raise exception 'Invalid attempt';end if;
 select * into q from public.assessment_questions where id=p_question;if not found or p_score>q.points then raise exception 'Invalid score';end if;
 select score into oldmark from public.assessment_answers where attempt_id=x.id and question_id=q.id;
 insert into public.assessment_grade_history(attempt_id,question_id,grader_id,old_score,new_score,note) values(x.id,q.id,(select auth.uid()),oldmark,p_score,coalesce(p_note,''));
 update public.assessment_answers set score=p_score,grader_note=coalesce(p_note,''),graded_by=(select auth.uid()),updated_at=clock_timestamp() where attempt_id=x.id and question_id=q.id;
 select coalesce(sum(score),0),bool_or(score is null) into total,pending from public.assessment_answers where attempt_id=x.id;
 pct:=round(total*100/nullif(x.total_points,0),2);select coalesce((x.definition_snapshot->>'pass_percent')::numeric,pass_percent) into passmark from public.course_assessments where id=x.assessment_id;
 update public.assessment_attempts set score=total,percent=pct,passed=case when pending then null else pct>=passmark end,status=case when pending then 'pending_review' else 'graded' end,approved_at=null,approved_by=null,released_at=null where id=x.id;
end $$;

create or replace function public.approve_assessment_result(p_attempt uuid) returns void language plpgsql security definer set search_path='' as $$
begin
 if not athari_private.course_staff('assessments.manage') then raise exception 'Access denied';end if;
 update public.assessment_attempts set status='approved',approved_at=clock_timestamp(),approved_by=(select auth.uid()),released_at=case when coalesce(definition_snapshot->>'result_policy','immediate') in ('manual','hidden') then clock_timestamp() else released_at end where id=p_attempt and status in ('graded','approved');
 if not found then raise exception 'Manual grading required';end if;
end $$;

create or replace function public.submit_assessment(p_attempt uuid) returns void
language plpgsql security definer set search_path='' as $$
declare aid uuid;
begin
 select assessment_id into aid from public.assessment_attempts where id=p_attempt and user_id=(select auth.uid());
 if aid is null or not athari_private.exam_member(aid) then raise exception 'Access denied';end if;
 perform athari_private.finalize_assessment(p_attempt);
end $$;
create or replace function public.course_member_names(p_users uuid[]) returns table(id uuid,display_name text)
language sql stable security definer set search_path='' as $$
select p.id,p.display_name from public.profiles p where cardinality(p_users)<=250 and p.id=any(p_users)
and ((athari_private.course_staff('courses.enrollments') or athari_private.course_staff('courses.students') or athari_private.course_staff('courses.reports') or athari_private.course_staff('certificates.manage') or athari_private.course_staff('assessments.manage'))
and (exists(select 1 from public.course_enrollment_requests r where r.user_id=p.id) or exists(select 1 from public.course_enrollments e where e.user_id=p.id))
or athari_private.course_staff('assessments.manage') and exists(select 1 from public.assessment_attempts x where x.user_id=p.id))
$$;
create function public.exam_attempt_directory(p_assessment uuid,p_query text default '',p_status text default '',p_pass text default '',p_from timestamptz default null,p_to timestamptz default null,p_offset int default 0,p_min numeric default null,p_max numeric default null)
returns table(id uuid,user_id uuid,display_name text,attempt_no int,status text,score numeric,percent numeric,total_points numeric,started_at timestamptz,submitted_at timestamptz,passed boolean)
language sql stable security definer set search_path='' as $$
select x.id,x.user_id,p.display_name,x.attempt_no,x.status,x.score,x.percent,x.total_points,x.started_at,x.submitted_at,x.passed
from public.assessment_attempts x join public.profiles p on p.id=x.user_id
where athari_private.course_staff('assessments.manage') and x.assessment_id=p_assessment
and (coalesce(p_query,'')='' or p.display_name ilike '%'||left(p_query,150)||'%' or x.user_id::text=p_query)
and (coalesce(p_status,'')='' or x.status=p_status)
and (coalesce(p_pass,'')='' or p_pass='passed' and x.passed is true or p_pass='failed' and x.passed is false or p_pass='pending' and x.passed is null)
and (p_from is null or x.started_at>=p_from) and (p_to is null or x.started_at<p_to) and (p_min is null or x.percent>=p_min) and (p_max is null or x.percent<=p_max)
order by x.started_at desc,x.id limit 51 offset greatest(0,least(100000,p_offset))
$$;
revoke all on function public.exam_attempt_directory(uuid,text,text,text,timestamptz,timestamptz,int,numeric,numeric) from public,anon,authenticated;
grant execute on function public.exam_attempt_directory(uuid,text,text,text,timestamptz,timestamptz,int,numeric,numeric) to authenticated;

-- Exam images are returned only to an entitled public catalog viewer (cover)
-- or the owner of an eligible attempt (question); keys never accompany media.
create function public.exam_image_asset(p_assessment uuid,p_attempt uuid default null,p_question uuid default null)
returns table(provider text,bucket text,object_path text,mime_type text)
language sql stable security definer set search_path='' as $$
select m.provider,m.bucket,m.object_path,m.mime_type from public.media_assets m
where m.status='Ready' and m.mime_type in ('image/jpeg','image/png','image/webp') and (
 (p_question is null and exists(select 1 from public.course_assessments a where a.id=p_assessment and a.cover_id=m.id
 and (athari_private.course_staff('assessments.manage') or a.status in ('published','scheduled') and (a.published_at is null or a.published_at<=now()) and (a.hidden_at is null or a.hidden_at>now()) and (a.audience_mode='all' or athari_private.exam_member(a.id)))))
 or exists(select 1 from public.assessment_questions q join public.assessment_attempts x on q.id=any(x.question_order) join public.course_assessments a on a.id=x.assessment_id
 where q.id=p_question and q.image_id=m.id and x.id=p_attempt and x.assessment_id=p_assessment and x.user_id=(select auth.uid()) and athari_private.exam_member(a.id)
 and (x.status='in_progress' and x.deadline>clock_timestamp() or athari_private.assessment_result_visible(x,a) and coalesce((x.definition_snapshot->>'allow_review')::boolean,a.allow_review))))
$$;
revoke all on function public.exam_image_asset(uuid,uuid,uuid) from public,anon,authenticated;
grant execute on function public.exam_image_asset(uuid,uuid,uuid) to anon,authenticated;
create function athari_private.exam_storage_visible(p_bucket text,p_path text) returns boolean
language sql stable security definer set search_path='' as $$
 select exists(select 1 from public.media_assets m join public.course_assessments a on a.cover_id=m.id
 where m.bucket=p_bucket and m.object_path=p_path and exists(select 1 from public.exam_image_asset(a.id,null,null)))
 or exists(select 1 from public.media_assets m join public.assessment_questions q on q.image_id=m.id join public.assessment_attempts x on x.assessment_id=q.assessment_id and x.user_id=(select auth.uid())
 where m.bucket=p_bucket and m.object_path=p_path and exists(select 1 from public.exam_image_asset(q.assessment_id,x.id,q.id)))
$$;
revoke all on function athari_private.exam_storage_visible(text,text) from public,anon,authenticated;
grant execute on function athari_private.exam_storage_visible(text,text) to anon,authenticated;
create policy exam_image_storage_read on storage.objects for select to anon,authenticated using(bucket_id='athari-direct' and athari_private.exam_storage_visible(bucket_id,name));
commit;
