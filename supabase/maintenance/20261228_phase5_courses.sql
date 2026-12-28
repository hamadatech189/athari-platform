-- Free scientific courses: additive, independent of public heritage.
create table public.courses(
 id uuid primary key default gen_random_uuid(), slug text not null unique check(length(slug) between 1 and 220),
 title text not null check(length(trim(title)) between 1 and 250), subtitle text not null default '',
 summary text not null default '', description text not null default '', objectives text not null default '',
 instructor text not null default 'الشيخ إمام بن علي الأثري', category_id uuid references public.categories(id),
 cover_id uuid references public.media_assets(id), keywords text[] not null default '{}',
 status text not null default 'draft' check(status in ('draft','upcoming','ongoing','completed','archived')),
 registration_status text not null default 'closed' check(registration_status in ('open','closed')),
 starts_at timestamptz, ends_at timestamptz, enrollment_opens_at timestamptz,enrollment_closes_at timestamptz,
 capacity int check(capacity is null or capacity>0), requirements text not null default '', instructions text not null default '',
 completion_requirements text not null default '', sequential boolean not null default false,
 certificate_policy text not null default 'completion' check(certificate_policy in ('none','completion','pass','manual')),
 watch_threshold integer not null default 90 check(watch_threshold between 1 and 100),
 created_at timestamptz not null default now(),updated_at timestamptz not null default now(),
 check(starts_at is null or ends_at is null or starts_at<ends_at),
 check(enrollment_opens_at is null or enrollment_closes_at is null or enrollment_opens_at<enrollment_closes_at)
);
create table public.course_sections(
 id uuid primary key default gen_random_uuid(), course_id uuid not null references public.courses(id),
 title text not null check(length(trim(title)) between 1 and 250), description text not null default '',
 cover_id uuid references public.media_assets(id),position int not null check(position>0),
 published boolean not null default false, available_at timestamptz, requires_previous boolean not null default false,
 created_at timestamptz not null default now(), unique(course_id,position) deferrable initially immediate,unique(id,course_id)
);
create table public.course_lessons(
 id uuid primary key default gen_random_uuid(),course_id uuid not null references public.courses(id),
 section_id uuid not null,foreign key(section_id,course_id) references public.course_sections(id,course_id),
 title text not null check(length(trim(title)) between 1 and 250),description text not null default '',
 kind text not null check(kind in ('video','audio','pdf','text')),
 media_id uuid references public.media_assets(id),thumbnail_id uuid references public.media_assets(id),pdf_id uuid references public.media_assets(id),audio_id uuid references public.media_assets(id),
 transcript text not null default '',duration_seconds int check(duration_seconds is null or duration_seconds>0),position int not null check(position>0),
 published boolean not null default false,available_at timestamptz,requires_previous boolean not null default false,
 created_at timestamptz not null default now(),unique(section_id,position) deferrable initially immediate,unique(id,course_id),
 check(not published or (case kind when 'video' then media_id is not null and duration_seconds is not null when 'audio' then media_id is not null and duration_seconds is not null when 'pdf' then pdf_id is not null else length(trim(transcript))>0 end))
);
create table public.course_enrollment_requests(
 id uuid primary key default gen_random_uuid(),course_id uuid not null references public.courses(id),user_id uuid not null references public.profiles(id),
 status text not null default 'pending' check(status in ('pending','accepted','rejected','cancelled','revoked')),
 requested_at timestamptz not null default now(),decided_at timestamptz,decided_by uuid references public.profiles(id),
 decision_note text not null default '' check(length(decision_note)<=1000)
);
create unique index course_enrollment_pending_unique on public.course_enrollment_requests(course_id,user_id) where status='pending';
create index course_enrollment_requests_user_idx on public.course_enrollment_requests(user_id,requested_at desc);
create index course_enrollment_requests_course_idx on public.course_enrollment_requests(course_id,status,requested_at);
create table public.course_enrollments(
 id uuid primary key default gen_random_uuid(),course_id uuid not null references public.courses(id),user_id uuid not null references public.profiles(id),
 request_id uuid not null references public.course_enrollment_requests(id),approved_by uuid not null references public.profiles(id),approved_at timestamptz not null default now(),
 status text not null default 'active' check(status in ('active','revoked')),revoked_at timestamptz,unique(course_id,user_id)
);
create index course_enrollment_user_idx on public.course_enrollments(user_id,status);
create table public.course_lesson_progress(
 user_id uuid not null references public.profiles(id),course_id uuid not null references public.courses(id),
 lesson_id uuid not null,foreign key(lesson_id,course_id) references public.course_lessons(id,course_id),
 position_seconds int not null default 0 check(position_seconds>=0),watched_seconds int not null default 0 check(watched_seconds>=0),
 completed_at timestamptz,updated_at timestamptz not null default now(),primary key(user_id,lesson_id)
);
create index course_progress_course_idx on public.course_lesson_progress(course_id,user_id);
create index course_sections_course_idx on public.course_sections(course_id);
create index course_lessons_course_idx on public.course_lessons(course_id);
create index course_lessons_media_idx on public.course_lessons(media_id);
create index course_lessons_pdf_idx on public.course_lessons(pdf_id);
create index course_lessons_audio_idx on public.course_lessons(audio_id);
create index course_lessons_thumb_idx on public.course_lessons(thumbnail_id);
create index courses_cover_idx on public.courses(cover_id);
create index course_sections_cover_idx on public.course_sections(cover_id);

create function athari_private.course_staff(p_permission text) returns boolean
language sql security definer stable set search_path='' as $$
select coalesce((select auth.jwt()->>'aal')='aal2',false) and athari_private.admin_has_permission(p_permission)
$$;
create function athari_private.course_member(p_course uuid) returns boolean
language sql security definer stable set search_path='' as $$
select exists(select 1 from public.course_enrollments e join public.courses c on c.id=e.course_id join public.profiles p on p.id=e.user_id
where e.course_id=p_course and e.user_id=(select auth.uid()) and e.status='active' and c.status in ('upcoming','ongoing','completed','archived')
and (not p.privacy_required or p.privacy_accepted_at is not null))
$$;
create function athari_private.course_section_access(p_section uuid) returns boolean
language sql security definer stable set search_path='' as $$
select exists(select 1 from public.course_sections s join public.courses c on c.id=s.course_id where s.id=p_section and s.published and c.status in ('ongoing','completed','archived') and (c.starts_at is null or c.starts_at<=now())
and (s.available_at is null or s.available_at<=now()) and athari_private.course_member(s.course_id)
and (not s.requires_previous or not exists(
 select 1 from public.course_sections prev join public.course_lessons pl on pl.section_id=prev.id
 where prev.course_id=s.course_id and prev.published and prev.position<s.position and pl.published
 and not exists(select 1 from public.course_lesson_progress p where p.lesson_id=pl.id and p.user_id=(select auth.uid()) and p.completed_at is not null)
)))
$$;
create function athari_private.course_lesson_access(p_lesson uuid) returns boolean
language sql security definer stable set search_path='' as $$
select exists(select 1 from public.course_lessons l join public.course_sections s on s.id=l.section_id join public.courses c on c.id=l.course_id
where l.id=p_lesson and l.published and (l.available_at is null or l.available_at<=now()) and athari_private.course_section_access(l.section_id)
and (not(l.requires_previous or c.sequential) or not exists(
 select 1 from public.course_lessons prev join public.course_sections ps on ps.id=prev.section_id
 where prev.course_id=l.course_id and prev.published and ps.published and (ps.position<s.position or (ps.position=s.position and prev.position<l.position))
 and not exists(select 1 from public.course_lesson_progress p where p.lesson_id=prev.id and p.user_id=(select auth.uid()) and p.completed_at is not null)
)))
$$;
revoke all on function athari_private.course_staff(text),athari_private.course_member(uuid),athari_private.course_section_access(uuid),athari_private.course_lesson_access(uuid) from public,anon,authenticated;
grant execute on function athari_private.course_staff(text),athari_private.course_member(uuid),athari_private.course_section_access(uuid),athari_private.course_lesson_access(uuid) to anon,authenticated;

alter table public.courses enable row level security;
alter table public.course_sections enable row level security;
alter table public.course_lessons enable row level security;
alter table public.course_enrollment_requests enable row level security;
alter table public.course_enrollments enable row level security;
alter table public.course_lesson_progress enable row level security;
revoke all on public.courses,public.course_sections,public.course_lessons,public.course_enrollment_requests,public.course_enrollments,public.course_lesson_progress from public,anon,authenticated;
grant select on public.courses to anon,authenticated;
grant select on public.course_sections,public.course_lessons,public.course_enrollment_requests,public.course_enrollments,public.course_lesson_progress to authenticated;
grant insert,update on public.courses,public.course_sections,public.course_lessons to authenticated;
create policy course_list_read on public.courses for select to anon,authenticated using(status<>'draft' or athari_private.course_staff('courses.manage'));
create policy course_admin_insert on public.courses for insert to authenticated with check(athari_private.course_staff('courses.manage'));
create policy course_admin_update on public.courses for update to authenticated using(athari_private.course_staff('courses.manage')) with check(athari_private.course_staff('courses.manage'));
create policy section_read on public.course_sections for select to authenticated using(athari_private.course_section_access(id) or athari_private.course_staff('courses.manage'));
create policy section_admin_insert on public.course_sections for insert to authenticated with check(athari_private.course_staff('courses.manage'));
create policy section_admin_update on public.course_sections for update to authenticated using(athari_private.course_staff('courses.manage')) with check(athari_private.course_staff('courses.manage'));
create policy lesson_read on public.course_lessons for select to authenticated using(athari_private.course_lesson_access(id) or athari_private.course_staff('courses.manage'));
create policy lesson_admin_insert on public.course_lessons for insert to authenticated with check(athari_private.course_staff('courses.manage'));
create policy lesson_admin_update on public.course_lessons for update to authenticated using(athari_private.course_staff('courses.manage')) with check(athari_private.course_staff('courses.manage'));
create policy requests_read on public.course_enrollment_requests for select to authenticated using(user_id=(select auth.uid()) or athari_private.course_staff('courses.enrollments'));
create policy enrollment_read on public.course_enrollments for select to authenticated using(user_id=(select auth.uid()) or athari_private.course_staff('courses.enrollments') or athari_private.course_staff('courses.students') or athari_private.course_staff('courses.reports'));
create policy progress_read on public.course_lesson_progress for select to authenticated using(user_id=(select auth.uid()) or athari_private.course_staff('courses.students') or athari_private.course_staff('courses.reports'));

-- Course descriptions and counts are public; the actual lesson contents stay behind RLS.
create function public.course_catalog_stats(p_course uuid)
returns table(section_count bigint,lesson_count bigint,active_students bigint,available_seats bigint)
language sql stable security definer set search_path='' as $$
select (select count(*) from public.course_sections s where s.course_id=c.id and s.published),
 (select count(*) from public.course_lessons l join public.course_sections s on s.id=l.section_id where l.course_id=c.id and l.published and s.published),
 (select count(*) from public.course_enrollments e where e.course_id=c.id and e.status='active'),
 case when c.capacity is null then null else greatest(0,c.capacity-(select count(*) from public.course_enrollments e where e.course_id=c.id and e.status='active')) end
from public.courses c where c.id=p_course and c.status<>'draft'
$$;
create function public.course_outline(p_course uuid)
returns table(section_id uuid,section_title text,section_position int,lesson_id uuid,lesson_title text,lesson_position int,kind text,duration_seconds int,available boolean,completed boolean,position_seconds int)
language sql stable security definer set search_path='' as $$
select s.id,s.title,s.position,l.id,l.title,l.position,l.kind,l.duration_seconds,
 athari_private.course_lesson_access(l.id),p.completed_at is not null,coalesce(p.position_seconds,0)
from public.course_sections s left join public.course_lessons l on l.section_id=s.id and l.published
left join public.course_lesson_progress p on p.lesson_id=l.id and p.user_id=(select auth.uid())
where s.course_id=p_course and s.published and athari_private.course_member(p_course)
order by s.position,l.position
$$;
create function public.request_course_enrollment(p_course uuid) returns uuid
language plpgsql security definer set search_path='' as $$
declare c public.courses; result uuid; uid uuid:=(select auth.uid());
begin
 if uid is null or not exists(select 1 from public.profiles p where p.id=uid and (not p.privacy_required or p.privacy_accepted_at is not null)) then raise exception 'Access denied'; end if;
 select * into c from public.courses where id=p_course for update;
 if not found or c.status not in ('upcoming','ongoing') or c.registration_status<>'open'
 or (c.enrollment_opens_at is not null and c.enrollment_opens_at>now()) or (c.enrollment_closes_at is not null and c.enrollment_closes_at<=now()) then raise exception 'Registration closed'; end if;
 if exists(select 1 from public.course_enrollments where course_id=p_course and user_id=uid and status='active') then raise exception 'Already enrolled'; end if;
 if c.capacity is not null and (select count(*) from public.course_enrollments where course_id=p_course and status='active')>=c.capacity then raise exception 'No available seats'; end if;
 select id into result from public.course_enrollment_requests where course_id=p_course and user_id=uid and status='pending';
 if result is not null then return result; end if;
 insert into public.course_enrollment_requests(course_id,user_id) values(p_course,uid) returning id into result;
 return result;
end $$;
create function public.cancel_course_enrollment(p_request uuid) returns void
language plpgsql security definer set search_path='' as $$
begin
 update public.course_enrollment_requests set status='cancelled',decided_at=now() where id=p_request and user_id=(select auth.uid()) and status='pending';
 if not found then raise exception 'Request unavailable'; end if;
end $$;
alter table public.user_notifications drop constraint user_notifications_notification_type_check;
alter table public.user_notifications add constraint user_notifications_notification_type_check check(notification_type in ('content','series','live','course','assessment','certificate','system'));
create function public.review_course_enrollment(p_request uuid,p_decision text,p_note text default '') returns void
language plpgsql security definer set search_path='' as $$
declare r public.course_enrollment_requests; c public.courses; actor uuid:=(select auth.uid());
begin
 if not athari_private.course_staff('courses.enrollments') or p_decision not in ('accepted','rejected','revoked') or length(coalesce(p_note,''))>1000 then raise exception 'Access denied'; end if;
 select * into r from public.course_enrollment_requests where id=p_request for update;
 if not found or (p_decision in ('accepted','rejected') and r.status<>'pending') or (p_decision='revoked' and r.status<>'accepted') then raise exception 'Invalid request status'; end if;
 select * into c from public.courses where id=r.course_id for update;
 if p_decision='accepted' then
  if c.status not in ('upcoming','ongoing') then raise exception 'Course unavailable'; end if;
  if c.capacity is not null and (select count(*) from public.course_enrollments where course_id=c.id and status='active')>=c.capacity then raise exception 'Capacity reached'; end if;
  insert into public.course_enrollments(course_id,user_id,request_id,approved_by,status) values(c.id,r.user_id,r.id,actor,'active')
  on conflict(course_id,user_id) do update set request_id=excluded.request_id,approved_by=excluded.approved_by,approved_at=now(),status='active',revoked_at=null;
 elsif p_decision='revoked' then
  update public.course_enrollments set status='revoked',revoked_at=now() where course_id=c.id and user_id=r.user_id and status='active';
 end if;
 update public.course_enrollment_requests set status=p_decision,decided_at=now(),decided_by=actor,decision_note=coalesce(p_note,'') where id=r.id;
 insert into public.user_notifications(user_id,event_key,notification_type,title,body,href)
 values(r.user_id,'course-request:'||r.id||':'||p_decision,'course',case p_decision when 'accepted' then 'تم قبول طلب الالتحاق' when 'rejected' then 'لم يُقبل طلب الالتحاق' else 'تم سحب الموافقة على الالتحاق' end,left(c.title||' — '||coalesce(p_note,''),500),'/courses/'||c.slug) on conflict(user_id,event_key) do nothing;
end $$;
create function public.complete_course_reading(p_lesson uuid) returns void
language plpgsql security definer set search_path='' as $$
declare l public.course_lessons;
begin
 if not athari_private.course_lesson_access(p_lesson) then raise exception 'Access denied'; end if;
 select * into l from public.course_lessons where id=p_lesson;
 if l.kind not in ('text','pdf') then raise exception 'Media completion is tracked by playback'; end if;
 insert into public.course_lesson_progress(user_id,course_id,lesson_id,completed_at) values((select auth.uid()),l.course_id,l.id,now())
 on conflict(user_id,lesson_id) do update set completed_at=coalesce(public.course_lesson_progress.completed_at,now()),updated_at=now();
end $$;
create function public.reorder_course_sections(p_course uuid,p_ids uuid[]) returns void
language plpgsql security definer set search_path='' as $$
begin
 if not athari_private.course_staff('courses.manage') or cardinality(p_ids)<>(select count(*) from public.course_sections where course_id=p_course) or cardinality(p_ids)<>(select count(distinct id) from unnest(p_ids) id) or exists(select 1 from unnest(p_ids) as a(candidate) where not exists(select 1 from public.course_sections s where s.id=a.candidate and s.course_id=p_course)) then raise exception 'Invalid order'; end if;
 perform 1 from public.courses where id=p_course for update;
 set constraints public.course_sections_course_id_position_key deferred;
 update public.course_sections s set position=a.ord::int from unnest(p_ids) with ordinality a(id,ord) where s.id=a.id and s.course_id=p_course;
end $$;
create function public.reorder_course_lessons(p_section uuid,p_ids uuid[]) returns void
language plpgsql security definer set search_path='' as $$
begin
 if not athari_private.course_staff('courses.manage') or cardinality(p_ids)<>(select count(*) from public.course_lessons where section_id=p_section) or cardinality(p_ids)<>(select count(distinct id) from unnest(p_ids) id) or exists(select 1 from unnest(p_ids) as a(candidate) where not exists(select 1 from public.course_lessons l where l.id=a.candidate and l.section_id=p_section)) then raise exception 'Invalid order'; end if;
 perform 1 from public.course_sections where id=p_section for update;
 set constraints public.course_lessons_section_id_position_key deferred;
 update public.course_lessons l set position=a.ord::int from unnest(p_ids) with ordinality a(id,ord) where l.id=a.id and l.section_id=p_section;
end $$;
revoke all on function public.course_catalog_stats(uuid),public.course_outline(uuid),public.request_course_enrollment(uuid),public.cancel_course_enrollment(uuid),public.review_course_enrollment(uuid,text,text),public.complete_course_reading(uuid),public.reorder_course_sections(uuid,uuid[]),public.reorder_course_lessons(uuid,uuid[]) from public,anon,authenticated;
grant execute on function public.course_catalog_stats(uuid) to anon,authenticated;
grant execute on function public.course_outline(uuid),public.request_course_enrollment(uuid),public.cancel_course_enrollment(uuid),public.review_course_enrollment(uuid,text,text),public.complete_course_reading(uuid),public.reorder_course_sections(uuid,uuid[]),public.reorder_course_lessons(uuid,uuid[]) to authenticated;
create trigger course_change_audit after insert or update on public.courses for each row execute function athari_private.audit_change();
create trigger section_change_audit after insert or update on public.course_sections for each row execute function athari_private.audit_change();
create trigger lesson_change_audit after insert or update on public.course_lessons for each row execute function athari_private.audit_change();
create trigger enrollment_request_audit after insert or update on public.course_enrollment_requests for each row execute function athari_private.audit_change();
create trigger enrollment_change_audit after insert or update on public.course_enrollments for each row execute function athari_private.audit_change();
