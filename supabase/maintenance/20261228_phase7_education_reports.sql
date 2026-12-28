-- Permission-scoped, real education aggregates, with no synthetic counts.
create function public.admin_course_reports(p_course uuid default null)
returns table(id uuid,title text,status text,registration_status text,starts_at timestamptz,updated_at timestamptz,cover_id uuid,requests bigint,accepted bigint,rejected bigint,active_students bigint,sections bigint,lessons bigint,students_started bigint,students_not_started bigint,students_completed bigint,completion_percent numeric,attempts bigint,passed_students bigint,certificates bigint)
language sql stable security definer set search_path='' as $$
with stats as (
 select c.*,(select count(*) from public.course_enrollment_requests r where r.course_id=c.id) requests,
 (select count(*) from public.course_enrollment_requests r where r.course_id=c.id and r.status='accepted') accepted,
 (select count(*) from public.course_enrollment_requests r where r.course_id=c.id and r.status='rejected') rejected,
 (select count(*) from public.course_enrollments e where e.course_id=c.id and e.status='active') active_students,
 (select count(*) from public.course_sections s where s.course_id=c.id) sections,
 (select count(*) from public.course_lessons l join public.course_sections s on s.id=l.section_id where l.course_id=c.id and l.published and s.published) lessons,
 (select count(*) from public.course_enrollments e where e.course_id=c.id and e.status='active' and exists(select 1 from public.course_lesson_progress p where p.course_id=c.id and p.user_id=e.user_id)) students_started,
 (select count(*) from public.course_enrollments e where e.course_id=c.id and e.status='active' and exists(select 1 from public.course_lessons l join public.course_sections s on s.id=l.section_id where l.course_id=c.id and l.published and s.published) and not exists(select 1 from public.course_lessons l join public.course_sections s on s.id=l.section_id where l.course_id=c.id and l.published and s.published and not exists(select 1 from public.course_lesson_progress p where p.lesson_id=l.id and p.user_id=e.user_id and p.completed_at is not null))) students_completed,
 (select count(*) from public.assessment_attempts x join public.course_assessments a on a.id=x.assessment_id where a.course_id=c.id and x.status<>'in_progress') attempts,
 (select count(distinct x.user_id) from public.assessment_attempts x join public.course_assessments a on a.id=x.assessment_id where a.course_id=c.id and x.passed is true) passed_students,
 (select count(*) from public.course_certificates x where x.course_id=c.id and x.status='issued') certificates
 from public.courses c where (p_course is null or c.id=p_course) and (athari_private.course_staff('courses.reports') or athari_private.course_staff('courses.manage'))
)
select s.id,s.title,s.status,s.registration_status,s.starts_at,s.updated_at,s.cover_id,s.requests,s.accepted,s.rejected,s.active_students,s.sections,s.lessons,s.students_started,greatest(0,s.active_students-s.students_started),s.students_completed,case when s.active_students>0 then round(100.0*s.students_completed/s.active_students,1) else 0 end,s.attempts,s.passed_students,s.certificates from stats s order by s.updated_at desc
$$;
create function public.admin_education_activity(p_days int default 30)
returns table(day date,registrations bigint,login_events bigint,watch_sessions bigint,watch_seconds bigint,submitted_exams bigint)
language sql stable security definer set search_path='' as $$
select d::date,
 case when athari_private.course_staff('users.view') then (select count(*) from public.profiles p where p.created_at>=d and p.created_at<d+interval '1 day' and not exists(select 1 from public.user_roles ur where ur.user_id=p.id)) end,
 (select count(*) from public.member_activity_events e where e.occurred_at>=d and e.occurred_at<d+interval '1 day' and (athari_private.course_staff('users.view') or exists(select 1 from public.course_enrollments ce where ce.user_id=e.user_id))),
 (select count(*) from public.course_watch_sessions w where w.started_at>=d and w.started_at<d+interval '1 day'),
 coalesce((select sum(w.counted_seconds)::bigint from public.course_watch_sessions w where w.started_at>=d and w.started_at<d+interval '1 day'),0),
 (select count(*) from public.assessment_attempts x where x.submitted_at>=d and x.submitted_at<d+interval '1 day')
from generate_series((current_date-greatest(1,least(p_days,366))+1)::timestamp,current_date::timestamp,interval '1 day') d
where athari_private.course_staff('courses.reports') or athari_private.course_staff('users.view') order by d
$$;
create function public.admin_education_overview() returns jsonb
language sql stable security definer set search_path='' as $$
select jsonb_build_object(
 'users',case when athari_private.course_staff('users.view') then (select count(*) from auth.users) end,
 'students',case when athari_private.course_staff('courses.students') or athari_private.course_staff('courses.reports') then (select count(distinct user_id) from public.course_enrollments where status='active') end,
 'courses',case when athari_private.course_staff('courses.manage') or athari_private.course_staff('courses.reports') then (select count(*) from public.courses where status<>'draft') end,
 'requests',case when athari_private.course_staff('courses.enrollments') then (select count(*) from public.course_enrollment_requests where status='pending') end,
 'lessons',case when athari_private.course_staff('courses.manage') or athari_private.course_staff('courses.reports') then (select count(*) from public.course_lessons where published) end,
 'exams',case when athari_private.course_staff('assessments.manage') or athari_private.course_staff('courses.reports') then (select count(*) from public.assessment_attempts where status<>'in_progress') end,
 'passed',case when athari_private.course_staff('assessments.manage') or athari_private.course_staff('courses.reports') then (select count(distinct user_id) from public.assessment_attempts where passed is true) end,
 'certificates',case when athari_private.course_staff('certificates.manage') or athari_private.course_staff('courses.reports') then (select count(*) from public.course_certificates where status='issued') end,
 'pending_grading',case when athari_private.course_staff('assessments.manage') then (select count(*) from public.assessment_attempts where status='pending_review') end,
 'pending_certificates',case when athari_private.course_staff('certificates.manage') then (select count(*) from public.course_certificates where status='pending') end,
 'questions',case when athari_private.course_staff('fatwa_inbox.manage') then (select count(*) from public.fatwa_submissions where status='pending') end
) where athari_private.course_staff('dashboard.view')
$$;
revoke all on function public.admin_course_reports(uuid),public.admin_education_activity(int),public.admin_education_overview() from public,anon,authenticated;
grant execute on function public.admin_course_reports(uuid),public.admin_education_activity(int),public.admin_education_overview() to authenticated;
