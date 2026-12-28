-- Authoritative per-student course dashboard: only the requesting user's education data.
create function public.student_course_dashboard()
returns table(course_id uuid,course_slug text,course_title text,course_status text,enrollment_status text,total_lessons bigint,completed_lessons bigint,watch_seconds bigint,last_lesson_id uuid,last_lesson_title text,last_activity timestamptz,next_lesson_id uuid)
language sql stable security definer set search_path='' as $$
select c.id,c.slug,c.title,c.status,e.status,
 (select count(*) from public.course_lessons l join public.course_sections s on s.id=l.section_id where l.course_id=c.id and l.published and s.published),
 (select count(*) from public.course_lesson_progress p join public.course_lessons l on l.id=p.lesson_id join public.course_sections s on s.id=l.section_id where p.course_id=c.id and p.user_id=e.user_id and p.completed_at is not null and l.published and s.published),
 coalesce((select sum(p.watched_seconds)::bigint from public.course_lesson_progress p where p.course_id=c.id and p.user_id=e.user_id),0),recent.lesson_id,recent.title,recent.updated_at,
 case when e.status='active' then (select l.id from public.course_lessons l join public.course_sections s on s.id=l.section_id
  where l.course_id=c.id and athari_private.course_lesson_access(l.id) and not exists(select 1 from public.course_lesson_progress p where p.lesson_id=l.id and p.user_id=e.user_id and p.completed_at is not null)
  order by s.position,l.position limit 1) end
from public.course_enrollments e join public.courses c on c.id=e.course_id
left join lateral (select p.lesson_id,l.title,p.updated_at from public.course_lesson_progress p join public.course_lessons l on l.id=p.lesson_id where p.course_id=c.id and p.user_id=e.user_id order by p.updated_at desc limit 1) recent on true
where e.user_id=(select auth.uid()) order by e.approved_at desc
$$;
revoke all on function public.student_course_dashboard() from public,anon,authenticated;
grant execute on function public.student_course_dashboard() to authenticated;
