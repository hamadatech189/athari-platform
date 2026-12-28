-- Restrict signed-in suspended members while preserving all existing records and public guest reading.
create policy active_member_gate on public.favorites as restrictive for all to authenticated using(athari_private.member_active((select auth.uid()))) with check(athari_private.member_active((select auth.uid())));
create policy active_member_gate on public.reading_progress as restrictive for all to authenticated using(athari_private.member_active((select auth.uid()))) with check(athari_private.member_active((select auth.uid())));
create policy active_member_gate on public.media_progress as restrictive for all to authenticated using(athari_private.member_active((select auth.uid()))) with check(athari_private.member_active((select auth.uid())));
create policy active_member_gate on public.lesson_notes as restrictive for all to authenticated using(athari_private.member_active((select auth.uid()))) with check(athari_private.member_active((select auth.uid())));
create policy active_member_gate on public.content_comments as restrictive for all to authenticated using(athari_private.member_active((select auth.uid()))) with check(athari_private.member_active((select auth.uid())));
create policy active_member_gate on public.content_reports as restrictive for all to authenticated using(athari_private.member_active((select auth.uid()))) with check(athari_private.member_active((select auth.uid())));
create policy active_member_gate on public.push_subscriptions as restrictive for all to authenticated using(athari_private.member_active((select auth.uid()))) with check(athari_private.member_active((select auth.uid())));
create policy active_member_gate on public.notification_preferences as restrictive for all to authenticated using(athari_private.member_active((select auth.uid()))) with check(athari_private.member_active((select auth.uid())));
create policy active_member_gate on public.user_notifications as restrictive for all to authenticated using(athari_private.member_active((select auth.uid()))) with check(athari_private.member_active((select auth.uid())));
create policy active_member_gate on public.course_lesson_progress as restrictive for all to authenticated using(athari_private.member_active((select auth.uid()))) with check(athari_private.member_active((select auth.uid())));
create policy active_member_gate on public.course_enrollment_requests as restrictive for all to authenticated using(athari_private.member_active((select auth.uid()))) with check(athari_private.member_active((select auth.uid())));
create policy active_member_gate on public.course_enrollments as restrictive for all to authenticated using(athari_private.member_active((select auth.uid()))) with check(athari_private.member_active((select auth.uid())));
create policy active_member_gate on public.course_certificates as restrictive for all to authenticated using(athari_private.member_active((select auth.uid()))) with check(athari_private.member_active((select auth.uid())));
CREATE OR REPLACE FUNCTION athari_private.certificate_eligible(p_course uuid, p_user uuid)
 RETURNS boolean
 LANGUAGE plpgsql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare cfg public.course_certificate_settings;
begin
 cfg:=athari_private.certificate_config(p_course);
 if not athari_private.member_active(p_user) or not coalesce(cfg.enabled,false) or not exists(select 1 from public.course_enrollments e join public.courses c on c.id=e.course_id where e.course_id=p_course and e.user_id=p_user and e.status='active' and c.status in ('ongoing','completed','archived')) then return false;end if;
 if cfg.require_completion and (
 not exists(select 1 from public.course_lessons l join public.course_sections s on s.id=l.section_id where l.course_id=p_course and l.published and s.published)
 or exists(select 1 from public.course_lessons l join public.course_sections s on s.id=l.section_id where l.course_id=p_course and l.published and s.published and not exists(select 1 from public.course_lesson_progress p where p.lesson_id=l.id and p.user_id=p_user and p.completed_at is not null))
 ) then return false;end if;
 if cfg.require_pass and (
 not exists(select 1 from public.course_assessments a where a.course_id=p_course and a.status='published' and (a.id=cfg.assessment_id or cfg.assessment_id is null and a.is_final))
 or exists(select 1 from public.course_assessments a where a.course_id=p_course and a.status='published' and (a.id=cfg.assessment_id or cfg.assessment_id is null and a.is_final) and not exists(select 1 from public.assessment_attempts x where x.assessment_id=a.id and x.user_id=p_user and x.passed is true and x.percent>=cfg.pass_percent and athari_private.assessment_result_visible(x,a)))
 ) then return false;end if;
 return true;
end $function$;

CREATE OR REPLACE FUNCTION athari_private.course_member(p_course uuid)
 RETURNS boolean
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
select exists(select 1 from public.course_enrollments e join public.courses c on c.id=e.course_id join public.profiles p on p.id=e.user_id
where e.course_id=p_course and e.user_id=(select auth.uid()) and e.status='active' and c.status in ('upcoming','ongoing','completed','archived')
and not p.account_suspended and (not p.privacy_required or p.privacy_accepted_at is not null))
$function$;

CREATE OR REPLACE FUNCTION public.course_member_names(p_users uuid[])
 RETURNS TABLE(id uuid, display_name text)
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
select p.id,p.display_name from public.profiles p
where cardinality(p_users)<=250 and p.id=any(p_users)
and (athari_private.course_staff('courses.enrollments') or athari_private.course_staff('courses.students') or athari_private.course_staff('courses.reports') or athari_private.course_staff('assessments.manage') or athari_private.course_staff('certificates.manage'))
and (exists(select 1 from public.course_enrollment_requests r where r.user_id=p.id) or exists(select 1 from public.course_enrollments e where e.user_id=p.id))
$function$;

CREATE OR REPLACE FUNCTION public.request_course_enrollment(p_course uuid)
 RETURNS uuid
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare c public.courses; result uuid; uid uuid:=(select auth.uid());
begin
 if uid is null or not exists(select 1 from public.profiles p where p.id=uid and not p.account_suspended and (not p.privacy_required or p.privacy_accepted_at is not null)) then raise exception 'Access denied'; end if;
 select * into c from public.courses where id=p_course for update;
 if not found or c.status not in ('upcoming','ongoing') or c.registration_status<>'open'
 or (c.enrollment_opens_at is not null and c.enrollment_opens_at>now()) or (c.enrollment_closes_at is not null and c.enrollment_closes_at<=now()) then raise exception 'Registration closed'; end if;
 if exists(select 1 from public.course_enrollments where course_id=p_course and user_id=uid and status='active') then raise exception 'Already enrolled'; end if;
 if c.capacity is not null and (select count(*) from public.course_enrollments where course_id=p_course and status='active')>=c.capacity then raise exception 'No available seats'; end if;
 select id into result from public.course_enrollment_requests where course_id=p_course and user_id=uid and status='pending';
 if result is not null then return result; end if;
 insert into public.course_enrollment_requests(course_id,user_id) values(p_course,uid) returning id into result;
 return result;
end $function$;

CREATE OR REPLACE FUNCTION public.submit_assessment(p_attempt uuid)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
begin
 if not athari_private.member_active((select auth.uid())) or not exists(select 1 from public.assessment_attempts x where x.id=p_attempt and x.user_id=(select auth.uid())) then raise exception 'Access denied';end if;
 perform athari_private.finalize_assessment(p_attempt);
end $function$;
