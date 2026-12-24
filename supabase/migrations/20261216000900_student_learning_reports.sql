-- Admin-facing student learning reports. Read-only SECURITY DEFINER RPCs
-- expose only fields needed for learning progress and assessment oversight.
begin;

create or replace function public.admin_student_learning_report(
 p_query text default '',
 p_limit integer default 50,
 p_offset integer default 0
)
returns table(
 user_id uuid,
 email text,
 display_name text,
 enrolled_courses bigint,
 completed_courses bigint,
 lessons_total bigint,
 lessons_completed bigint,
 progress_percent numeric,
 assessment_attempts bigint,
 graded_assessments bigint,
 average_score numeric,
 latest_activity timestamptz,
 total_rows bigint
)
language plpgsql stable security definer set search_path='' as $$
declare needle text:=left(trim(coalesce(p_query,'')),120);
begin
 if not athari_private.admin_has_permission('users.view') then raise exception 'Access denied'; end if;
 return query
 with base_users as (
  select u.id,u.email::text,coalesce(p.display_name,'') as display_name,u.created_at
  from auth.users u left join public.profiles p on p.id=u.id
  where not exists(select 1 from public.user_roles ur where ur.user_id=u.id)
   and (needle='' or u.email ilike '%'||needle||'%' or p.display_name ilike '%'||needle||'%' or u.id::text=needle)
 ), enrollment_stats as (
  select e.user_id,count(*) as enrolled_courses,
   count(*) filter(where e.status='completed') as completed_courses
  from public.course_enrollments e group by e.user_id
 ), lesson_stats as (
  select e.user_id,count(l.id) as lessons_total,
   count(l.id) filter(where coalesce(lp.completed,false)) as lessons_completed,
   max(lp.updated_at) as last_lesson_activity
  from public.course_enrollments e
  join public.course_sections s on s.course_id=e.course_id
  join public.course_lessons l on l.section_id=s.id
  left join public.course_lesson_progress lp on lp.lesson_id=l.id and lp.user_id=e.user_id
  where e.status in ('active','completed')
  group by e.user_id
 ), assessment_stats as (
  select a.user_id,count(*) as assessment_attempts,
   count(*) filter(where a.status='graded') as graded_assessments,
   avg(a.score/nullif(a.max_score,0)*100) filter(where a.status='graded' and a.max_score>0) as average_score,
   max(coalesce(a.submitted_at,a.started_at)) as last_assessment_activity
  from public.assessment_attempts a group by a.user_id
 ), activity as (
  select e.user_id,max(e.enrolled_at) as last_enrollment
  from public.course_enrollments e group by e.user_id
 ), combined as (
  select b.id,b.email,b.display_name,
   coalesce(es.enrolled_courses,0)::bigint as enrolled_courses,
   coalesce(es.completed_courses,0)::bigint as completed_courses,
   coalesce(ls.lessons_total,0)::bigint as lessons_total,
   coalesce(ls.lessons_completed,0)::bigint as lessons_completed,
   case when coalesce(ls.lessons_total,0)=0 then 0::numeric
    else round(ls.lessons_completed::numeric*100/ls.lessons_total,1) end as progress_percent,
   coalesce(ast.assessment_attempts,0)::bigint as assessment_attempts,
   coalesce(ast.graded_assessments,0)::bigint as graded_assessments,
   round(ast.average_score,1) as average_score,
   greatest(b.created_at,ac.last_enrollment,ls.last_lesson_activity,ast.last_assessment_activity) as latest_activity
  from base_users b
  left join enrollment_stats es on es.user_id=b.id
  left join lesson_stats ls on ls.user_id=b.id
  left join assessment_stats ast on ast.user_id=b.id
  left join activity ac on ac.user_id=b.id
 ), counted as (
  select count(*)::bigint as n from combined
 )
 select c.id,c.email,c.display_name,c.enrolled_courses,c.completed_courses,c.lessons_total,c.lessons_completed,
  c.progress_percent,c.assessment_attempts,c.graded_assessments,c.average_score,c.latest_activity,counted.n
 from combined c cross join counted
 order by c.latest_activity desc nulls last,c.display_name
 limit greatest(1,least(coalesce(p_limit,50),100))
 offset greatest(0,coalesce(p_offset,0));
end $$;

create or replace function public.admin_student_course_detail(p_user_id uuid)
returns table(
 course_id uuid,
 course_title text,
 enrollment_status text,
 enrolled_at timestamptz,
 completed_at timestamptz,
 lessons_total bigint,
 lessons_completed bigint,
 progress_percent numeric
)
language plpgsql stable security definer set search_path='' as $$
begin
 if not athari_private.admin_has_permission('users.view') then raise exception 'Access denied'; end if;
 return query
 select c.id,c.title,e.status,e.enrolled_at,e.completed_at,
  count(l.id)::bigint,
  (count(l.id) filter(where coalesce(lp.completed,false)))::bigint,
  case when count(l.id)=0 then 0::numeric else round((count(l.id) filter(where coalesce(lp.completed,false)))::numeric*100/count(l.id),1) end
 from public.course_enrollments e
 join public.courses c on c.id=e.course_id
 left join public.course_sections s on s.course_id=c.id
 left join public.course_lessons l on l.section_id=s.id
 left join public.course_lesson_progress lp on lp.lesson_id=l.id and lp.user_id=e.user_id
 where e.user_id=p_user_id
 group by c.id,c.title,e.status,e.enrolled_at,e.completed_at
 order by e.enrolled_at desc;
end $$;

create or replace function public.admin_student_assessment_detail(p_user_id uuid)
returns table(
 attempt_id uuid,
 assessment_title text,
 assessment_type text,
 attempt_status text,
 started_at timestamptz,
 submitted_at timestamptz,
 score numeric,
 max_score numeric,
 percentage numeric,
 passed boolean
)
language plpgsql stable security definer set search_path='' as $$
begin
 if not athari_private.admin_has_permission('users.view') then raise exception 'Access denied'; end if;
 return query
 select at.id,a.title,a.assessment_type,at.status,at.started_at,at.submitted_at,at.score,at.max_score,
  case when at.max_score>0 then round(at.score/at.max_score*100,1) else null end,at.passed
 from public.assessment_attempts at
 join public.assessments a on a.id=at.assessment_id
 where at.user_id=p_user_id
 order by at.started_at desc limit 200;
end $$;

revoke all on function public.admin_student_learning_report(text,integer,integer) from public,anon;
revoke all on function public.admin_student_course_detail(uuid) from public,anon;
revoke all on function public.admin_student_assessment_detail(uuid) from public,anon;
grant execute on function public.admin_student_learning_report(text,integer,integer) to authenticated;
grant execute on function public.admin_student_course_detail(uuid) to authenticated;
grant execute on function public.admin_student_assessment_detail(uuid) to authenticated;

notify pgrst,'reload schema';
commit;
