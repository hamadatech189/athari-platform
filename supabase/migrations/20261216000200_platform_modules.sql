-- P3-P9 foundation: courses, assessments, public fatwa questions,
-- announcements, web-push subscriptions, live events and normalized geography.
-- Additive only: existing tables and records are preserved.
begin;

-- Fine-grained feature permissions. Existing role assignments are preserved.
insert into public.admin_permissions(permission_key,label,group_name) values
 ('courses.manage','إدارة الدورات','التعليم'),
 ('assessments.manage','إدارة الاختبارات والامتحانات','التعليم'),
 ('fatwa_inbox.manage','إدارة أسئلة الزوار','الفتاوى'),
 ('announcements.manage','إدارة الإعلانات العلوية','التسويق'),
 ('notifications.manage','إدارة الإشعارات','التواصل'),
 ('live.manage','إدارة البث المباشر','التواصل')
on conflict(permission_key) do update set label=excluded.label,group_name=excluded.group_name;

-- Geographic hierarchy is normalized. Seed only stable country codes here;
-- administrative divisions and localities are imported in later data batches.
create table if not exists public.geo_countries(
 code char(2) primary key,
 name_ar text not null,
 phone_code text,
 active boolean not null default true
);
create table if not exists public.geo_admin_areas(
 id uuid primary key default gen_random_uuid(),
 country_code char(2) not null references public.geo_countries(code) on delete restrict,
 name_ar text not null,
 area_type text not null default 'governorate',
 unique(country_code,name_ar)
);
create table if not exists public.geo_localities(
 id uuid primary key default gen_random_uuid(),
 admin_area_id uuid not null references public.geo_admin_areas(id) on delete restrict,
 name_ar text not null,
 locality_type text not null default 'city',
 unique(admin_area_id,name_ar)
);
insert into public.geo_countries(code,name_ar,phone_code) values
('AF','أفغانستان','+93'),('AL','ألبانيا','+355'),('DZ','الجزائر','+213'),
('AZ','أذربيجان','+994'),('BH','البحرين','+973'),('BD','بنغلاديش','+880'),
('BN','بروناي','+673'),('BF','بوركينا فاسو','+226'),('TD','تشاد','+235'),
('KM','جزر القمر','+269'),('DJ','جيبوتي','+253'),('EG','مصر','+20'),
('GM','غامبيا','+220'),('GN','غينيا','+224'),('GW','غينيا بيساو','+245'),
('ID','إندونيسيا','+62'),('IR','إيران','+98'),('IQ','العراق','+964'),
('JO','الأردن','+962'),('KZ','كازاخستان','+7'),('KW','الكويت','+965'),
('KG','قيرغيزستان','+996'),('LB','لبنان','+961'),('LY','ليبيا','+218'),
('MY','ماليزيا','+60'),('MV','المالديف','+960'),('ML','مالي','+223'),
('MR','موريتانيا','+222'),('MA','المغرب','+212'),('NE','النيجر','+227'),
('NG','نيجيريا','+234'),('OM','عُمان','+968'),('PK','باكستان','+92'),
('PS','فلسطين','+970'),('QA','قطر','+974'),('SA','السعودية','+966'),
('SN','السنغال','+221'),('SL','سيراليون','+232'),('SO','الصومال','+252'),
('SD','السودان','+249'),('SR','سورينام','+597'),('SY','سوريا','+963'),
('TJ','طاجيكستان','+992'),('TG','توغو','+228'),('TN','تونس','+216'),
('TR','تركيا','+90'),('TM','تركمانستان','+993'),('UG','أوغندا','+256'),
('AE','الإمارات','+971'),('UZ','أوزبكستان','+998'),('YE','اليمن','+967')
on conflict(code) do update set name_ar=excluded.name_ar,phone_code=excluded.phone_code;

-- Courses and curriculum hierarchy.
create table if not exists public.courses(
 id uuid primary key default gen_random_uuid(),
 title text not null check(length(trim(title)) between 2 and 250),
 slug text not null unique,
 description text not null default '',
 cover_id uuid references public.media_assets(id) on delete restrict,
 status public.content_status not null default 'Draft',
 access_level text not null default 'account' check(access_level in ('account','enrolled')),
 enrollment_open boolean not null default true,
 display_order integer not null default 0,
 starts_at timestamptz, ends_at timestamptz,
 created_by uuid not null default auth.uid() references public.profiles(id) on delete restrict,
 created_at timestamptz not null default now(), updated_at timestamptz not null default now(),
 deleted_at timestamptz,
 check(ends_at is null or starts_at is null or ends_at>=starts_at)
);
create table if not exists public.course_sections(
 id uuid primary key default gen_random_uuid(),
 course_id uuid not null references public.courses(id) on delete restrict,
 title text not null, description text not null default '',
 display_order integer not null default 0,
 created_at timestamptz not null default now(),
 unique(course_id,display_order)
);
create table if not exists public.course_lessons(
 id uuid primary key default gen_random_uuid(),
 section_id uuid not null references public.course_sections(id) on delete restrict,
 title text not null, description text not null default '',
 content_id uuid references public.content_items(id) on delete restrict,
 asset_id uuid references public.media_assets(id) on delete restrict,
 external_video_url text,
 duration_seconds integer check(duration_seconds is null or duration_seconds>=0),
 is_preview boolean not null default false,
 display_order integer not null default 0,
 created_at timestamptz not null default now(),
 check(content_id is not null or asset_id is not null or external_video_url is not null)
);
create table if not exists public.course_enrollments(
 id uuid primary key default gen_random_uuid(),
 course_id uuid not null references public.courses(id) on delete restrict,
 user_id uuid not null references public.profiles(id) on delete cascade,
 status text not null default 'active' check(status in ('active','completed','cancelled')),
 enrolled_at timestamptz not null default now(), completed_at timestamptz,
 unique(course_id,user_id)
);
create table if not exists public.course_lesson_progress(
 user_id uuid not null references public.profiles(id) on delete cascade,
 lesson_id uuid not null references public.course_lessons(id) on delete cascade,
 completed boolean not null default false,
 position_seconds integer not null default 0 check(position_seconds>=0),
 updated_at timestamptz not null default now(),
 primary key(user_id,lesson_id)
);

-- Exams: question bank, randomized attempts, graded answers.
create table if not exists public.assessments(
 id uuid primary key default gen_random_uuid(),
 course_id uuid references public.courses(id) on delete restrict,
 title text not null, description text not null default '',
 assessment_type text not null default 'exam' check(assessment_type in ('exam','quiz','practice')),
 status public.content_status not null default 'Draft',
 duration_minutes integer check(duration_minutes is null or duration_minutes between 1 and 600),
 pass_mark numeric(5,2) not null default 50 check(pass_mark between 0 and 100),
 max_attempts integer check(max_attempts is null or max_attempts between 1 and 100),
 shuffle_questions boolean not null default true,
 show_answers_after_submit boolean not null default true,
 available_from timestamptz, available_until timestamptz,
 created_by uuid not null default auth.uid() references public.profiles(id) on delete restrict,
 created_at timestamptz not null default now(), updated_at timestamptz not null default now()
);
create table if not exists public.assessment_questions(
 id uuid primary key default gen_random_uuid(),
 assessment_id uuid not null references public.assessments(id) on delete restrict,
 question_text text not null,
 question_type text not null default 'single_choice' check(question_type in ('single_choice','multiple_choice','true_false','short_answer')),
 points numeric(7,2) not null default 1 check(points>0),
 explanation text not null default '',
 display_order integer not null default 0
);
create table if not exists public.assessment_options(
 id uuid primary key default gen_random_uuid(),
 question_id uuid not null references public.assessment_questions(id) on delete restrict,
 option_text text not null,
 is_correct boolean not null default false,
 display_order integer not null default 0
);
create table if not exists public.assessment_attempts(
 id uuid primary key default gen_random_uuid(),
 assessment_id uuid not null references public.assessments(id) on delete restrict,
 user_id uuid not null references public.profiles(id) on delete cascade,
 status text not null default 'in_progress' check(status in ('in_progress','submitted','graded','expired')),
 started_at timestamptz not null default now(), submitted_at timestamptz,
 score numeric(9,2), max_score numeric(9,2), passed boolean,
 unique(id,user_id)
);
create table if not exists public.assessment_answers(
 id uuid primary key default gen_random_uuid(),
 attempt_id uuid not null references public.assessment_attempts(id) on delete cascade,
 question_id uuid not null references public.assessment_questions(id) on delete restrict,
 selected_option_ids uuid[] not null default '{}',
 answer_text text,
 awarded_points numeric(7,2),
 is_correct boolean,
 unique(attempt_id,question_id)
);

-- Visitor-submitted fatwa questions are private until reviewed and answered.
create table if not exists public.fatwa_submissions(
 id uuid primary key default gen_random_uuid(),
 user_id uuid references public.profiles(id) on delete set null,
 full_name text not null check(length(trim(full_name)) between 2 and 160),
 email text not null check(length(trim(email))<=254),
 phone text,
 category_id uuid references public.categories(id) on delete set null,
 topic text not null check(length(trim(topic)) between 3 and 220),
 question text not null check(length(trim(question)) between 10 and 12000),
 status text not null default 'pending' check(status in ('pending','in_review','answered','published','rejected')),
 answer text,
 answered_by uuid references public.profiles(id) on delete set null,
 answered_at timestamptz,
 published_content_id uuid references public.content_items(id) on delete set null,
 notify_requester boolean not null default true,
 created_at timestamptz not null default now(), updated_at timestamptz not null default now()
);

-- Rotating top-of-site announcement bar.
create table if not exists public.announcements(
 id uuid primary key default gen_random_uuid(),
 title text not null check(length(trim(title)) between 1 and 180),
 body text not null default '',
 target_url text not null default '/' check(target_url like '/%' or target_url like 'https://%'),
 background_color text not null default '#174936',
 text_color text not null default '#ffffff',
 is_active boolean not null default false,
 display_order integer not null default 0,
 starts_at timestamptz, ends_at timestamptz,
 created_by uuid references public.profiles(id) on delete set null,
 created_at timestamptz not null default now(), updated_at timestamptz not null default now(),
 check(ends_at is null or starts_at is null or ends_at>starts_at)
);
create table if not exists public.push_subscriptions(
 id uuid primary key default gen_random_uuid(),
 user_id uuid not null references public.profiles(id) on delete cascade,
 endpoint text not null,
 p256dh text not null,
 auth_secret text not null,
 user_agent text,
 created_at timestamptz not null default now(),
 last_seen_at timestamptz not null default now(),
 unique(user_id,endpoint)
);
create table if not exists public.live_events(
 id uuid primary key default gen_random_uuid(),
 title text not null,
 description text not null default '',
 provider text not null default 'youtube' check(provider in ('youtube','external')),
 video_id text,
 stream_url text,
 scheduled_at timestamptz,
 status text not null default 'scheduled' check(status in ('scheduled','live','ended','cancelled')),
 notify_subscribers boolean not null default true,
 created_by uuid references public.profiles(id) on delete set null,
 created_at timestamptz not null default now(), updated_at timestamptz not null default now()
);

-- Useful indexes for admin screens and student dashboards.
create index if not exists courses_status_order_idx on public.courses(status,display_order) where deleted_at is null;
create index if not exists course_sections_course_idx on public.course_sections(course_id,display_order);
create index if not exists course_lessons_section_idx on public.course_lessons(section_id,display_order);
create index if not exists enrollments_user_idx on public.course_enrollments(user_id,enrolled_at desc);
create index if not exists assessments_status_idx on public.assessments(status,available_from);
create index if not exists assessment_questions_order_idx on public.assessment_questions(assessment_id,display_order);
create index if not exists attempts_user_idx on public.assessment_attempts(user_id,started_at desc);
create index if not exists fatwa_submissions_status_idx on public.fatwa_submissions(status,created_at desc);
create index if not exists announcements_active_idx on public.announcements(is_active,display_order);
create index if not exists live_events_schedule_idx on public.live_events(status,scheduled_at);

-- RLS: private data is never readable by anonymous visitors.
alter table public.geo_countries enable row level security;
alter table public.geo_admin_areas enable row level security;
alter table public.geo_localities enable row level security;
alter table public.courses enable row level security;
alter table public.course_sections enable row level security;
alter table public.course_lessons enable row level security;
alter table public.course_enrollments enable row level security;
alter table public.course_lesson_progress enable row level security;
alter table public.assessments enable row level security;
alter table public.assessment_questions enable row level security;
alter table public.assessment_options enable row level security;
alter table public.assessment_attempts enable row level security;
alter table public.assessment_answers enable row level security;
alter table public.fatwa_submissions enable row level security;
alter table public.announcements enable row level security;
alter table public.push_subscriptions enable row level security;
alter table public.live_events enable row level security;

revoke all on public.geo_countries,public.geo_admin_areas,public.geo_localities,
 public.courses,public.course_sections,public.course_lessons,public.course_enrollments,
 public.course_lesson_progress,public.assessments,public.assessment_questions,
 public.assessment_options,public.assessment_attempts,public.assessment_answers,
 public.fatwa_submissions,public.announcements,public.push_subscriptions,public.live_events
from public,anon,authenticated;

grant select on public.geo_countries,public.geo_admin_areas,public.geo_localities to anon,authenticated;
grant select on public.courses,public.course_sections,public.course_lessons,
 public.assessments,public.assessment_questions,public.assessment_options,
 public.announcements,public.live_events to authenticated;
grant select,insert,update on public.course_enrollments,public.course_lesson_progress to authenticated;
grant select,insert,update on public.assessment_attempts,public.assessment_answers to authenticated;
grant insert on public.fatwa_submissions to anon,authenticated;
grant select,update on public.fatwa_submissions to authenticated;
grant select,insert,update,delete on public.push_subscriptions to authenticated;

create policy geo_countries_read on public.geo_countries for select to anon,authenticated using(active);
create policy geo_admin_areas_read on public.geo_admin_areas for select to anon,authenticated using(true);
create policy geo_localities_read on public.geo_localities for select to anon,authenticated using(true);

create policy courses_read_signed_in on public.courses for select to authenticated
 using(status='Published' and deleted_at is null or athari_private.admin_has_permission('courses.manage'));
create policy course_sections_read_signed_in on public.course_sections for select to authenticated
 using(exists(select 1 from public.courses c where c.id=course_id and (c.status='Published' and c.deleted_at is null or athari_private.admin_has_permission('courses.manage'))));
create policy course_lessons_read_signed_in on public.course_lessons for select to authenticated
 using(exists(select 1 from public.course_sections s join public.courses c on c.id=s.course_id where s.id=section_id and (c.status='Published' and c.deleted_at is null or athari_private.admin_has_permission('courses.manage'))));
create policy course_enrollments_own_read on public.course_enrollments for select to authenticated
 using(user_id=auth.uid() or athari_private.admin_has_permission('courses.manage'));
create policy course_enrollments_own_insert on public.course_enrollments for insert to authenticated
 with check(user_id=auth.uid() and exists(select 1 from public.courses c where c.id=course_id and c.status='Published' and c.enrollment_open));
create policy course_progress_own_all on public.course_lesson_progress for all to authenticated
 using(user_id=auth.uid()) with check(user_id=auth.uid());

create policy assessments_read_signed_in on public.assessments for select to authenticated
 using(status='Published' or athari_private.admin_has_permission('assessments.manage'));
create policy questions_read_signed_in on public.assessment_questions for select to authenticated
 using(exists(select 1 from public.assessments a where a.id=assessment_id and (a.status='Published' or athari_private.admin_has_permission('assessments.manage'))));
create policy options_read_signed_in on public.assessment_options for select to authenticated
 using(exists(select 1 from public.assessment_questions q join public.assessments a on a.id=q.assessment_id where q.id=question_id and (a.status='Published' or athari_private.admin_has_permission('assessments.manage'))));
create policy attempts_own_read on public.assessment_attempts for select to authenticated
 using(user_id=auth.uid() or athari_private.admin_has_permission('assessments.manage'));
create policy attempts_own_insert on public.assessment_attempts for insert to authenticated
 with check(user_id=auth.uid());
create policy answers_own_read on public.assessment_answers for select to authenticated
 using(exists(select 1 from public.assessment_attempts a where a.id=attempt_id and (a.user_id=auth.uid() or athari_private.admin_has_permission('assessments.manage'))));
create policy answers_own_insert on public.assessment_answers for insert to authenticated
 with check(exists(select 1 from public.assessment_attempts a where a.id=attempt_id and a.user_id=auth.uid() and a.status='in_progress'));

create policy fatwa_submit_visitor on public.fatwa_submissions for insert to anon,authenticated
 with check(user_id is null or user_id=auth.uid());
create policy fatwa_own_read on public.fatwa_submissions for select to authenticated
 using(user_id=auth.uid() or athari_private.admin_has_permission('fatwa_inbox.manage'));
create policy fatwa_admin_update on public.fatwa_submissions for update to authenticated
 using(athari_private.admin_has_permission('fatwa_inbox.manage'))
 with check(athari_private.admin_has_permission('fatwa_inbox.manage'));

create policy announcements_read_signed_in on public.announcements for select to authenticated
 using(is_active and (starts_at is null or starts_at<=now()) and (ends_at is null or ends_at>now()) or athari_private.admin_has_permission('announcements.manage'));
create policy push_own_all on public.push_subscriptions for all to authenticated
 using(user_id=auth.uid()) with check(user_id=auth.uid());
create policy live_events_read_signed_in on public.live_events for select to authenticated
 using(status in ('scheduled','live') or athari_private.admin_has_permission('live.manage'));

-- A public read-only function exposes only currently active announcement data.
create or replace function public.active_announcements()
returns table(id uuid,title text,body text,target_url text,background_color text,text_color text)
language sql stable security definer set search_path='' as $$
 select a.id,a.title,a.body,a.target_url,a.background_color,a.text_color
 from public.announcements a where a.is_active and (a.starts_at is null or a.starts_at<=now())
 and (a.ends_at is null or a.ends_at>now()) order by a.display_order,a.created_at desc limit 5
$$;
revoke all on function public.active_announcements() from public;
grant execute on function public.active_announcements() to anon,authenticated;

-- Safe read-only geo lookup APIs used by cascading registration selects.
create or replace function public.geo_areas(p_country char(2))
returns table(id uuid,name_ar text)
language sql stable security invoker set search_path='' as $$
 select id,name_ar from public.geo_admin_areas where country_code=p_country order by name_ar
$$;
create or replace function public.geo_locality_list(p_area uuid)
returns table(id uuid,name_ar text)
language sql stable security invoker set search_path='' as $$
 select id,name_ar from public.geo_localities where admin_area_id=p_area order by name_ar
$$;
grant execute on function public.geo_areas(char) to anon,authenticated;
grant execute on function public.geo_locality_list(uuid) to anon,authenticated;

-- Trigger: when a question is answered/published, create an in-platform notice for its member.
create or replace function athari_private.notify_fatwa_submitter()
returns trigger language plpgsql security definer set search_path='' as $$
begin
 if new.user_id is not null and new.status in ('answered','published')
    and (tg_op='INSERT' or old.status not in ('answered','published')) then
  insert into public.user_notifications(user_id,event_key,notification_type,title,body,href)
  values(new.user_id,'fatwa-answer:'||new.id::text,'content','تم الرد على سؤالك الشرعي',
   'تم تحديث حالة سؤالك. افتح حسابك لمتابعة التفاصيل.','/account')
  on conflict(user_id,event_key) do nothing;
 end if;
 return new;
end $$;
drop trigger if exists notify_fatwa_submitter on public.fatwa_submissions;
create trigger notify_fatwa_submitter after insert or update of status on public.fatwa_submissions
 for each row execute function athari_private.notify_fatwa_submitter();
revoke all on function athari_private.notify_fatwa_submitter() from public,anon,authenticated;


-- Account-only access policy (the approved product decision is account access).
-- Existing anonymous grants remain harmless because RLS denies anonymous rows.
create or replace function athari_private.read_content(cid uuid) returns boolean
language sql stable security definer set search_path='' as $$
 select auth.uid() is not null and exists(
  select 1 from public.content_items c where c.id=cid and
   ((c.status='Published' and c.deleted_at is null and (c.published_at is null or c.published_at<=now()))
    or athari_private.can_edit(c.created_by))
 )
$$;
create or replace function athari_private.read_series(sid uuid) returns boolean
language sql stable security definer set search_path='' as $$
 select auth.uid() is not null and exists(
  select 1 from public.scientific_series s where s.id=sid and
   ((s.status='Published' and s.deleted_at is null) or athari_private.can_edit(s.created_by))
 )
$$;
drop policy if exists read_content on public.content_items;
create policy read_content on public.content_items for select to authenticated
 using ((status='Published' and deleted_at is null and (published_at is null or published_at<=now())) or athari_private.can_edit(created_by));
drop policy if exists read_content on public.scientific_series;
create policy read_content on public.scientific_series for select to authenticated
 using ((status='Published' and deleted_at is null) or athari_private.can_edit(created_by));
-- Remove anonymous table grants on archive data while preserving authenticated access.
revoke select on public.content_items,public.scientific_series,public.audio_lessons,
 public.video_lessons,public.books,public.transcripts,public.daawa_clips,public.fatwas,
 public.content_tags,public.series_episodes,public.episode_content,public.media_assets
from anon;
grant select on public.content_items,public.scientific_series,public.audio_lessons,
 public.video_lessons,public.books,public.transcripts,public.daawa_clips,public.fatwas,
 public.content_tags,public.series_episodes,public.episode_content to authenticated;
-- Public search RPCs return no archive records without a valid account session.
create or replace function public.archive_search(q text, section text default null, category uuid default null, newest boolean default true, page_offset integer default 0, page_size integer default 12)
returns table(id uuid, kind text, title text, slug text, summary text, published_at timestamptz, score real)
language sql stable security invoker set search_path='' as $$
 with query as (select plainto_tsquery('simple',public.normalize_arabic(left(coalesce(q,''),200))) as ts),
 entries as (
  select c.id,c.kind::text kind,c.title,c.slug,c.summary,c.published_at,c.category_id,
   setweight(to_tsvector('simple',public.normalize_arabic(c.title)),'A') ||
   to_tsvector('simple',public.normalize_arabic(concat_ws(' ',c.summary,c.description,cat.name,t.body,f.question,f.answer))) doc
  from public.content_items c left join public.categories cat on cat.id=c.category_id
  left join public.transcripts t on t.content_id=c.id left join public.fatwas f on f.content_id=c.id
  where c.status='Published' and c.deleted_at is null and (c.published_at is null or c.published_at<=now())
  union all
  select s.id,'series',s.title,s.slug,s.description,s.created_at,s.category_id,
   to_tsvector('simple',public.normalize_arabic(concat_ws(' ',s.title,s.description,cat.name)))
  from public.scientific_series s left join public.categories cat on cat.id=s.category_id
  where s.status='Published' and s.deleted_at is null
 )
 select e.id,e.kind,e.title,e.slug,e.summary,e.published_at,ts_rank(e.doc,query.ts)
 from entries e cross join query
 where auth.uid() is not null
  and (section is null or e.kind=section or (section='library' and e.kind in ('book','transcript')))
  and (category is null or e.category_id=category)
  and (trim(coalesce(q,''))='' or e.doc @@ query.ts)
 order by case when not newest then ts_rank(e.doc,query.ts) end desc nulls last,e.published_at desc nulls last,e.id
 limit greatest(1,least(coalesce(page_size,12),50)) offset greatest(0,least(coalesce(page_offset,0),100000));
$$;
-- Media URLs are issued only for signed-in visitors and published content.
create or replace function public.archive_asset(asset uuid)
returns table(provider text,bucket text,object_path text,mime_type text,size_bytes bigint,duration_seconds numeric,width integer,height integer)
language sql stable security definer set search_path='' as $$
 select m.provider,m.bucket,m.object_path,m.mime_type,m.size_bytes,m.duration_seconds,m.width,m.height
 from public.media_assets m where auth.uid() is not null and m.id=asset and m.status='Ready'
 and exists(select 1 from public.content_items c where c.status='Published' and c.deleted_at is null
  and (c.published_at is null or c.published_at<=now())
  and (c.cover_id=m.id or exists(select 1 from public.audio_lessons a where a.content_id=c.id and a.asset_id=m.id)
   or exists(select 1 from public.video_lessons v where v.content_id=c.id and v.asset_id=m.id)
   or exists(select 1 from public.books b where b.content_id=c.id and b.asset_id=m.id)
   or exists(select 1 from public.daawa_clips d where d.content_id=c.id and d.asset_id=m.id)
   or exists(select 1 from public.fatwas f where f.content_id=c.id and f.attachment_id=m.id)))
$$;


-- Never expose answer keys to students. The raw options table is admin-only;
-- students read a safe projection that omits is_correct.
revoke select on public.assessment_options from authenticated;
grant select,insert,update,delete on public.assessment_options to authenticated;
drop policy if exists options_read_signed_in on public.assessment_options;
create policy options_admin_only on public.assessment_options for select to authenticated
 using(athari_private.admin_has_permission('assessments.manage'));
create policy options_admin_write on public.assessment_options for all to authenticated
 using(athari_private.admin_has_permission('assessments.manage'))
 with check(athari_private.admin_has_permission('assessments.manage'));
create or replace view public.assessment_options_public
with (security_invoker=true) as
 select id,question_id,option_text,display_order from public.assessment_options;
grant select on public.assessment_options_public to authenticated;

-- A single-use grading endpoint. Correct answers are computed server-side.
create or replace function public.submit_assessment_attempt(p_attempt uuid)
returns table(score numeric,max_score numeric,passed boolean)
language plpgsql security definer set search_path='' as $$
declare aid uuid; total numeric:=0; earned numeric:=0; q record; ans public.assessment_answers%rowtype;
 correct_ids uuid[]; selected_count integer; correct_count integer;
begin
 select assessment_id into aid from public.assessment_attempts
 where id=p_attempt and user_id=auth.uid() and status='in_progress' for update;
 if aid is null then raise exception 'Attempt not available'; end if;
 for q in select id,question_type,points from public.assessment_questions where assessment_id=aid loop
  total:=total+q.points;
  select * into ans from public.assessment_answers where attempt_id=p_attempt and question_id=q.id;
  select coalesce(array_agg(id order by id),'{}'::uuid[]) into correct_ids
   from public.assessment_options where question_id=q.id and is_correct;
  selected_count:=coalesce(cardinality(ans.selected_option_ids),0);
  correct_count:=coalesce((select count(*) from unnest(ans.selected_option_ids) x where x=any(correct_ids)),0);
  if q.question_type in ('single_choice','true_false') and selected_count=1 and correct_count=1 and cardinality(correct_ids)=1 then
    earned:=earned+q.points;
    update public.assessment_answers set awarded_points=q.points,is_correct=true where id=ans.id;
  elsif q.question_type='multiple_choice' and cardinality(correct_ids)>0 and selected_count=cardinality(correct_ids) and correct_count=cardinality(correct_ids) then
    earned:=earned+q.points;
    update public.assessment_answers set awarded_points=q.points,is_correct=true where id=ans.id;
  elsif ans.id is not null then
    update public.assessment_answers set awarded_points=0,is_correct=false where id=ans.id;
  end if;
 end loop;
 update public.assessment_attempts a set status='graded',submitted_at=now(),score=earned,max_score=total,
  passed=(case when total=0 then false else earned/total*100 end)>=(select pass_mark from public.assessments where id=aid)
 where a.id=p_attempt;
 return query select earned,total,(case when total=0 then false else earned/total*100 end)>=(select pass_mark from public.assessments where id=aid);
end $$;
revoke all on function public.submit_assessment_attempt(uuid) from public,anon;
grant execute on function public.submit_assessment_attempt(uuid) to authenticated;

-- Seed a reliable initial set of Egyptian governorates and Saudi regions.
insert into public.geo_admin_areas(country_code,name_ar,area_type) values
('EG','القاهرة','محافظة'),('EG','الجيزة','محافظة'),('EG','الإسكندرية','محافظة'),('EG','الدقهلية','محافظة'),('EG','البحر الأحمر','محافظة'),('EG','البحيرة','محافظة'),('EG','الفيوم','محافظة'),('EG','الغربية','محافظة'),('EG','الإسماعيلية','محافظة'),('EG','المنوفية','محافظة'),('EG','المنيا','محافظة'),('EG','القليوبية','محافظة'),('EG','الوادي الجديد','محافظة'),('EG','الشرقية','محافظة'),('EG','السويس','محافظة'),('EG','أسوان','محافظة'),('EG','أسيوط','محافظة'),('EG','بني سويف','محافظة'),('EG','بورسعيد','محافظة'),('EG','دمياط','محافظة'),('EG','جنوب سيناء','محافظة'),('EG','كفر الشيخ','محافظة'),('EG','مطروح','محافظة'),('EG','الأقصر','محافظة'),('EG','قنا','محافظة'),('EG','شمال سيناء','محافظة'),('EG','سوهاج','محافظة'),
('SA','منطقة الرياض','منطقة'),('SA','منطقة مكة المكرمة','منطقة'),('SA','منطقة المدينة المنورة','منطقة'),('SA','منطقة القصيم','منطقة'),('SA','المنطقة الشرقية','منطقة'),('SA','منطقة عسير','منطقة'),('SA','منطقة تبوك','منطقة'),('SA','منطقة حائل','منطقة'),('SA','الحدود الشمالية','منطقة'),('SA','منطقة جازان','منطقة'),('SA','منطقة نجران','منطقة'),('SA','منطقة الباحة','منطقة'),('SA','منطقة الجوف','منطقة')
on conflict(country_code,name_ar) do nothing;


-- Admin authoring policies for all new module tables.
create policy courses_admin_write on public.courses for all to authenticated
 using(athari_private.admin_has_permission('courses.manage'))
 with check(athari_private.admin_has_permission('courses.manage'));
create policy course_sections_admin_write on public.course_sections for all to authenticated
 using(athari_private.admin_has_permission('courses.manage'))
 with check(athari_private.admin_has_permission('courses.manage'));
create policy course_lessons_admin_write on public.course_lessons for all to authenticated
 using(athari_private.admin_has_permission('courses.manage'))
 with check(athari_private.admin_has_permission('courses.manage'));
create policy assessments_admin_write on public.assessments for all to authenticated
 using(athari_private.admin_has_permission('assessments.manage'))
 with check(athari_private.admin_has_permission('assessments.manage'));
create policy questions_admin_write on public.assessment_questions for all to authenticated
 using(athari_private.admin_has_permission('assessments.manage'))
 with check(athari_private.admin_has_permission('assessments.manage'));
create policy fatwa_admin_write on public.fatwa_submissions for all to authenticated
 using(athari_private.admin_has_permission('fatwa_inbox.manage'))
 with check(athari_private.admin_has_permission('fatwa_inbox.manage'));
create policy announcements_admin_write on public.announcements for all to authenticated
 using(athari_private.admin_has_permission('announcements.manage'))
 with check(athari_private.admin_has_permission('announcements.manage'));
create policy live_events_admin_write on public.live_events for all to authenticated
 using(athari_private.admin_has_permission('live.manage'))
 with check(athari_private.admin_has_permission('live.manage'));
create policy push_subscriptions_admin_read on public.push_subscriptions for select to authenticated
 using(athari_private.admin_has_permission('notifications.manage'));
-- Grant admin CRUD verbs; row-level policies above still enforce each module permission.
grant insert,update,delete on public.courses,public.course_sections,public.course_lessons,
 public.assessments,public.assessment_questions,public.assessment_options,
 public.announcements,public.live_events to authenticated;
grant update on public.fatwa_submissions to authenticated;


notify pgrst,'reload schema';
commit;
