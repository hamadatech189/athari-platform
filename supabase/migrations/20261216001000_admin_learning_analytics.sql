-- Consolidated admin analytics for student, course and assessment performance.
begin;

create or replace function public.admin_learning_overview()
returns table(
 total_students bigint,
 enrolled_students bigint,
 active_enrollments bigint,
 completed_enrollments bigint,
 total_courses bigint,
 published_courses bigint,
 total_assessments bigint,
 submitted_attempts bigint,
 graded_attempts bigint,
 average_assessment_score numeric,
 students_with_activity_30d bigint
)
language plpgsql stable security definer set search_path='' as $$
begin
 if not athari_private.admin_has_permission('users.view') then raise exception 'Access denied'; end if;
 return query
 select
  (select count(*) from auth.users u where not exists(select 1 from public.user_roles ur where ur.user_id=u.id)),
  (select count(distinct e.user_id) from public.course_enrollments e where e.status in ('active','completed')),
  (select count(*) from public.course_enrollments e where e.status='active'),
  (select count(*) from public.course_enrollments e where e.status='completed'),
  (select count(*) from public.courses c where c.deleted_at is null),
  (select count(*) from public.courses c where c.deleted_at is null and c.status='Published'),
  (select count(*) from public.assessments a),
  (select count(*) from public.assessment_attempts a where a.status in ('submitted','graded')),
  (select count(*) from public.assessment_attempts a where a.status='graded'),
  (select round(avg(a.score/nullif(a.max_score,0)*100),1) from public.assessment_attempts a where a.status='graded' and a.max_score>0),
  (select count(distinct x.user_id) from (
    select e.user_id from public.course_enrollments e where e.enrolled_at>=now()-interval '30 days'
    union
    select p.user_id from public.course_lesson_progress p where p.updated_at>=now()-interval '30 days'
    union
    select a.user_id from public.assessment_attempts a where coalesce(a.submitted_at,a.started_at)>=now()-interval '30 days'
  ) x);
end $$;

create or replace function public.admin_course_performance_report()
returns table(
 course_id uuid,
 course_title text,
 course_status text,
 enrollment_count bigint,
 active_enrollments bigint,
 completed_enrollments bigint,
 lessons_count bigint,
 completed_lesson_records bigint,
 average_progress numeric,
 last_enrollment timestamptz
)
language plpgsql stable security definer set search_path='' as $$
begin
 if not athari_private.admin_has_permission('users.view') then raise exception 'Access denied'; end if;
 return query
 with lessons as (
  select s.course_id,count(l.id)::bigint as lesson_count
  from public.course_sections s left join public.course_lessons l on l.section_id=s.id
  group by s.course_id
 ), progress as (
  select e.course_id,e.user_id,
   count(l.id)::bigint as total_lessons,
   count(l.id) filter(where coalesce(lp.completed,false))::bigint as done_lessons
  from public.course_enrollments e
  join public.course_sections s on s.course_id=e.course_id
  join public.course_lessons l on l.section_id=s.id
  left join public.course_lesson_progress lp on lp.lesson_id=l.id and lp.user_id=e.user_id
  where e.status in ('active','completed')
  group by e.course_id,e.user_id
 ), progress_summary as (
  select course_id,
   sum(done_lessons)::bigint as completed_lesson_records,
   round(avg(case when total_lessons=0 then 0 else done_lessons::numeric*100/total_lessons end),1) as average_progress
  from progress group by course_id
 )
 select c.id,c.title,c.status::text,
  count(e.id)::bigint,
  (count(e.id) filter(where e.status='active'))::bigint,
  (count(e.id) filter(where e.status='completed'))::bigint,
  coalesce(l.lessons_count,0)::bigint,
  coalesce(ps.completed_lesson_records,0)::bigint,
  coalesce(ps.average_progress,0)::numeric,
  max(e.enrolled_at)
 from public.courses c
 left join public.course_enrollments e on e.course_id=c.id
 left join lessons l on l.course_id=c.id
 left join progress_summary ps on ps.course_id=c.id
 where c.deleted_at is null
 group by c.id,c.title,c.status,l.lessons_count,ps.completed_lesson_records,ps.average_progress
 order by count(e.id) desc,c.title;
end $$;

create or replace function public.admin_assessment_performance_report()
returns table(
 assessment_id uuid,
 assessment_title text,
 assessment_type text,
 assessment_status text,
 attempt_count bigint,
 submitted_count bigint,
 graded_count bigint,
 passed_count bigint,
 average_score numeric,
 pass_rate numeric,
 latest_attempt timestamptz
)
language plpgsql stable security definer set search_path='' as $$
begin
 if not athari_private.admin_has_permission('users.view') then raise exception 'Access denied'; end if;
 return query
 select a.id,a.title,a.assessment_type,a.status::text,
  count(at.id)::bigint,
  (count(at.id) filter(where at.status in ('submitted','graded')))::bigint,
  (count(at.id) filter(where at.status='graded'))::bigint,
  (count(at.id) filter(where at.status='graded' and at.passed is true))::bigint,
  round(avg(at.score/nullif(at.max_score,0)*100) filter(where at.status='graded' and at.max_score>0),1),
  case when count(at.id) filter(where at.status='graded' and at.passed is not null)=0 then null
   else round(count(at.id) filter(where at.status='graded' and at.passed is true)::numeric*100/
    count(at.id) filter(where at.status='graded' and at.passed is not null),1) end,
  max(coalesce(at.submitted_at,at.started_at))
 from public.assessments a
 left join public.assessment_attempts at on at.assessment_id=a.id
 group by a.id,a.title,a.assessment_type,a.status
 order by count(at.id) desc,a.title;
end $$;

revoke all on function public.admin_learning_overview() from public,anon;
revoke all on function public.admin_course_performance_report() from public,anon;
revoke all on function public.admin_assessment_performance_report() from public,anon;
grant execute on function public.admin_learning_overview() to authenticated;
grant execute on function public.admin_course_performance_report() to authenticated;
grant execute on function public.admin_assessment_performance_report() to authenticated;

notify pgrst,'reload schema';
commit;
