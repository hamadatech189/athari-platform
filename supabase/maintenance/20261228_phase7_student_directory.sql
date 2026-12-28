-- Member account state and actual educational reporting. No account status is changed by this migration.
alter table public.profiles add column account_suspended boolean not null default false;
alter table public.profiles add column suspended_at timestamptz;
alter table public.profiles add column suspended_by uuid references public.profiles(id);
create function athari_private.member_active(p_user uuid) returns boolean
language sql stable security definer set search_path='' as $$
select exists(select 1 from public.profiles where id=p_user and not account_suspended)
$$;
revoke all on function athari_private.member_active(uuid) from public,anon,authenticated;
grant execute on function athari_private.member_active(uuid) to authenticated;
create function athari_private.student_scope(p_user uuid) returns boolean
language sql stable security definer set search_path='' as $$
select athari_private.course_staff('users.view') or athari_private.course_staff('users.manage') or
 ((athari_private.course_staff('courses.students') or athari_private.course_staff('courses.enrollments') or athari_private.course_staff('courses.reports'))
 and (exists(select 1 from public.course_enrollments where user_id=p_user) or exists(select 1 from public.course_enrollment_requests where user_id=p_user)))
$$;
revoke all on function athari_private.student_scope(uuid) from public,anon,authenticated;
create function public.admin_set_member_status(p_user uuid,p_suspended boolean) returns void
language plpgsql security definer set search_path='' as $$
declare old_state boolean; actor uuid:=(select auth.uid());
begin
 if not athari_private.course_staff('users.manage') or p_user=actor or p_suspended is null or exists(select 1 from public.user_roles where user_id=p_user) then raise exception 'Member status access denied';end if;
 select account_suspended into old_state from public.profiles where id=p_user for update;if not found then raise exception 'Member not found';end if;
 if old_state is distinct from p_suspended then
  update public.profiles set account_suspended=p_suspended,suspended_at=case when p_suspended then now() else null end,suspended_by=case when p_suspended then actor else null end where id=p_user;
  insert into public.audit_logs(actor_id,action,table_name,old_data,new_data) values(actor,'MEMBER_STATUS','profiles',jsonb_build_object('id',p_user,'suspended',old_state),jsonb_build_object('id',p_user,'suspended',p_suspended));
 end if;
end $$;
create function public.admin_update_member_summary(p_user uuid,p_name text,p_phone text) returns void
language plpgsql security definer set search_path='' as $$
declare prior public.profiles;
begin
 if not athari_private.course_staff('users.manage') or exists(select 1 from public.user_roles where user_id=p_user) or length(btrim(p_name)) not between 2 and 120 or length(p_phone)>24 or (p_phone<>'' and p_phone !~ '^\+?[0-9]{7,15}$') then raise exception 'Member update access denied';end if;
 select * into prior from public.profiles where id=p_user for update;if not found then raise exception 'Member missing';end if;
 update public.profiles set display_name=btrim(p_name),phone=p_phone where id=p_user;
 insert into public.audit_logs(actor_id,action,table_name,old_data,new_data) values((select auth.uid()),'MEMBER_PROFILE','profiles',jsonb_build_object('id',p_user,'display_name',prior.display_name),jsonb_build_object('id',p_user,'display_name',btrim(p_name)));
end $$;
create table public.member_activity_events(
 id uuid primary key default gen_random_uuid(),user_id uuid not null references public.profiles(id),kind text not null check(kind in ('login')),
 event_key text not null,occurred_at timestamptz not null default now(),unique(user_id,event_key)
);
create index member_activity_date_idx on public.member_activity_events(occurred_at);
alter table public.member_activity_events enable row level security;
revoke all on public.member_activity_events from public,anon,authenticated;
grant select on public.member_activity_events to authenticated;
create policy member_activity_own_read on public.member_activity_events for select to authenticated using(user_id=(select auth.uid()) or athari_private.course_staff('users.view') or athari_private.course_staff('courses.reports'));
create function public.record_member_login() returns void language plpgsql security definer set search_path='' as $$
declare uid uuid:=(select auth.uid());session text:=(select auth.jwt()->>'session_id');
begin if uid is null or session is null or length(session)>100 or not athari_private.member_active(uid) then return;end if;insert into public.member_activity_events(user_id,kind,event_key) values(uid,'login',session) on conflict(user_id,event_key) do nothing;end $$;
create function public.admin_student_directory(p_q text default '',p_course uuid default null,p_status text default '',p_enrollment text default '',p_progress text default '',p_result text default '',p_from date default null,p_to date default null,p_offset int default 0,p_limit int default 40)
returns table(id uuid,display_name text,email text,created_at timestamptz,account_status text,enrolled_courses bigint,active_courses bigint,completed_lessons bigint,total_lessons bigint,progress_percent numeric,last_activity timestamptz,passed boolean,total_count bigint)
language sql stable security definer set search_path='' as $$
with eligible as (
 select p.id,p.display_name,u.email::text,p.created_at,case when p.account_suspended or coalesce(u.banned_until>now(),false) then 'suspended' else 'active' end account_status,
 (select count(*) from public.course_enrollments e where e.user_id=p.id) enrolled_courses,
 (select count(*) from public.course_enrollments e where e.user_id=p.id and e.status='active') active_courses,
 (select count(*) from public.course_lesson_progress g where g.user_id=p.id and g.completed_at is not null and (p_course is null or g.course_id=p_course)) completed_lessons,
 (select count(*) from public.course_enrollments e join public.course_lessons l on l.course_id=e.course_id join public.course_sections s on s.id=l.section_id where e.user_id=p.id and e.status='active' and l.published and s.published and (p_course is null or e.course_id=p_course)) total_lessons,
 greatest(u.last_sign_in_at,(select max(g.updated_at) from public.course_lesson_progress g where g.user_id=p.id),(select max(x.submitted_at) from public.assessment_attempts x where x.user_id=p.id)) last_activity,
 (select bool_or(x.passed) from public.assessment_attempts x join public.course_assessments a on a.id=x.assessment_id where x.user_id=p.id and x.status in ('graded','approved') and (p_course is null or a.course_id=p_course)) passed
 from public.profiles p join auth.users u on u.id=p.id
 where athari_private.student_scope(p.id) and not exists(select 1 from public.user_roles ur where ur.user_id=p.id)
 and (coalesce(p_q,'')='' or lower(p.display_name) like '%'||lower(left(p_q,120))||'%' or lower(coalesce(u.email,'')) like '%'||lower(left(p_q,120))||'%')
 and (p_course is null or exists(select 1 from public.course_enrollments e where e.user_id=p.id and e.course_id=p_course) or exists(select 1 from public.course_enrollment_requests r where r.user_id=p.id and r.course_id=p_course))
 and (p_enrollment='' or exists(select 1 from public.course_enrollments e where e.user_id=p.id and (p_course is null or e.course_id=p_course) and e.status=p_enrollment) or exists(select 1 from public.course_enrollment_requests r where r.user_id=p.id and (p_course is null or r.course_id=p_course) and r.status=p_enrollment))
 and (p_from is null or p.created_at>=p_from::timestamptz) and (p_to is null or p.created_at<(p_to+1)::timestamptz)
),filtered as (
 select e.*,case when e.total_lessons>0 then least(100,round(e.completed_lessons*100.0/e.total_lessons,1)) else 0 end progress_percent
 from eligible e where (p_status='' or e.account_status=p_status) and (p_progress='' or (p_progress='not_started' and e.completed_lessons=0 and not exists(select 1 from public.course_lesson_progress p where p.user_id=e.id)) or (p_progress='completed' and e.total_lessons>0 and e.completed_lessons>=e.total_lessons) or (p_progress='started' and exists(select 1 from public.course_lesson_progress p where p.user_id=e.id) and (e.total_lessons=0 or e.completed_lessons<e.total_lessons)))
 and (p_result='' or p_result='pass' and e.passed is true or p_result='fail' and e.passed is false or p_result='none' and e.passed is null)
)
select f.id,f.display_name,f.email,f.created_at,f.account_status,f.enrolled_courses,f.active_courses,f.completed_lessons,f.total_lessons,f.progress_percent,f.last_activity,f.passed,count(*) over() from filtered f order by f.created_at desc,f.id limit greatest(1,least(p_limit,200)) offset greatest(0,least(p_offset,100000))
$$;
create function public.admin_student_detail(p_user uuid) returns jsonb
language plpgsql stable security definer set search_path='' as $$
declare prof record;can_private boolean;
begin
 if not athari_private.student_scope(p_user) or exists(select 1 from public.user_roles where user_id=p_user) then raise exception 'Access denied';end if;
 can_private:=athari_private.course_staff('users.view') or athari_private.course_staff('users.manage');
 select p.id,p.display_name,u.email,p.created_at,p.account_suspended,u.last_sign_in_at,case when can_private then p.phone end phone,case when can_private then p.country_name end country_name,case when can_private then p.administrative_area end administrative_area,case when can_private then p.locality end locality,case when can_private then p.birth_date end birth_date,case when can_private then p.gender end gender into prof from public.profiles p join auth.users u on u.id=p.id where p.id=p_user;
 if not found then raise exception 'Not found';end if;
 return jsonb_build_object('profile',to_jsonb(prof),
 'enrollments',(select coalesce(jsonb_agg(jsonb_build_object('course_id',c.id,'title',c.title,'status',e.status,'approved_at',e.approved_at) order by e.approved_at desc),'[]') from public.course_enrollments e join public.courses c on c.id=e.course_id where e.user_id=p_user),
 'requests',(select coalesce(jsonb_agg(jsonb_build_object('id',r.id,'title',c.title,'status',r.status,'requested_at',r.requested_at,'decided_at',r.decided_at,'note',r.decision_note) order by r.requested_at desc),'[]') from public.course_enrollment_requests r join public.courses c on c.id=r.course_id where r.user_id=p_user),
 'watch',(select coalesce(jsonb_agg(jsonb_build_object('lesson_id',l.id,'course',c.title,'section',s.title,'lesson',l.title,'duration',l.duration_seconds,'watched_seconds',g.watched_seconds,'coverage_seconds',g.coverage_seconds,'position_seconds',g.position_seconds,'completed_at',g.completed_at,'first_entry',(select min(w.started_at) from public.course_watch_sessions w where w.lesson_id=l.id and w.user_id=p_user),'last_entry',(select max(w.last_seen) from public.course_watch_sessions w where w.lesson_id=l.id and w.user_id=p_user),'session_count',(select count(*) from public.course_watch_sessions w where w.lesson_id=l.id and w.user_id=p_user),'sessions',(select coalesce(jsonb_agg(to_jsonb(w) order by w.started_at desc),'[]') from (select started_at,last_seen,ended_at,counted_seconds,last_position from public.course_watch_sessions w where w.lesson_id=l.id and w.user_id=p_user order by started_at desc limit 50) w)) order by g.updated_at desc),'[]') from public.course_lesson_progress g join public.course_lessons l on l.id=g.lesson_id join public.course_sections s on s.id=l.section_id join public.courses c on c.id=l.course_id where g.user_id=p_user),
 'attempts',(select coalesce(jsonb_agg(jsonb_build_object('id',x.id,'title',a.title,'status',x.status,'score',x.score,'total_points',x.total_points,'percent',x.percent,'passed',x.passed,'started_at',x.started_at,'submitted_at',x.submitted_at) order by x.started_at desc),'[]') from public.assessment_attempts x join public.course_assessments a on a.id=x.assessment_id where x.user_id=p_user),
 'certificates',(select coalesce(jsonb_agg(jsonb_build_object('id',x.id,'course_title',x.course_title,'status',x.status,'certificate_number',x.certificate_number,'issued_at',x.issued_at,'revoked_at',x.revoked_at) order by x.requested_at desc),'[]') from public.course_certificates x where x.user_id=p_user),
 'activity',(select coalesce(jsonb_agg(to_jsonb(e) order by e.occurred_at desc),'[]') from (select occurred_at,kind from public.member_activity_events where user_id=p_user order by occurred_at desc limit 100) e));
end $$;
revoke all on function public.admin_set_member_status(uuid,boolean),public.admin_update_member_summary(uuid,text,text),public.record_member_login(),public.admin_student_directory(text,uuid,text,text,text,text,date,date,int,int),public.admin_student_detail(uuid) from public,anon,authenticated;
grant execute on function public.admin_set_member_status(uuid,boolean),public.admin_update_member_summary(uuid,text,text),public.record_member_login(),public.admin_student_directory(text,uuid,text,text,text,text,date,date,int,int),public.admin_student_detail(uuid) to authenticated;
