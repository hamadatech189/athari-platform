-- Prepared only; apply after backup and staging review.
create table if not exists public.learning_certificates (
 id uuid primary key default gen_random_uuid(),
 user_id uuid not null references auth.users(id) on delete cascade,
 course_id uuid not null references public.learning_courses(id) on delete cascade,
 attempt_id uuid not null unique references public.learning_attempts(id) on delete restrict,
 verification_code uuid not null unique default gen_random_uuid(),
 issued_at timestamptz not null default now(),
 unique(user_id,course_id)
);
create index if not exists learning_certificates_owner_idx on public.learning_certificates(user_id,issued_at desc);
alter table public.learning_certificates enable row level security;
create policy "learning_certificates_own" on public.learning_certificates for select to authenticated using((select auth.uid())=user_id);
grant select on public.learning_certificates to authenticated;
revoke insert,update,delete on public.learning_certificates from anon,authenticated;
-- Issuance uses a passing, server-scored attempt for the same student and course.
create or replace function public.learning_issue_certificate(p_course uuid)
returns table(certificate_id uuid,verification_code uuid,issued_at timestamptz)
language plpgsql security definer set search_path='' as $$
declare v_uid uuid:=auth.uid();v_attempt uuid;v_cert record;
begin
 if v_uid is null then raise exception 'Authentication required';end if;
 if not exists(select 1 from public.learning_enrollments en where en.user_id=v_uid and en.course_id=p_course) then raise exception 'Enrollment required';end if;
 select a.id into v_attempt
 from public.learning_attempts a join public.learning_exams e on e.id=a.exam_id
 where a.user_id=v_uid and e.course_id=p_course and a.passed=true
 order by a.submitted_at desc limit 1;
 if v_attempt is null then raise exception 'No passing exam attempt';end if;
 insert into public.learning_certificates(user_id,course_id,attempt_id)
 values(v_uid,p_course,v_attempt)
 on conflict(user_id,course_id) do nothing;
 return query select c.id,c.verification_code,c.issued_at from public.learning_certificates c where c.user_id=v_uid and c.course_id=p_course;
end $$;
revoke all on function public.learning_issue_certificate(uuid) from public,anon;
grant execute on function public.learning_issue_certificate(uuid) to authenticated;
-- Owner-only authoring requires a live role assignment and MFA, not editable user metadata.
create or replace function public.learning_is_owner()
returns boolean language sql stable security definer set search_path='' as $$
 select auth.uid() is not null and coalesce(auth.jwt()->>'aal','')='aal2'
 and exists(select 1 from public.user_roles r where r.user_id=auth.uid() and r.role='OWNER' and r.active=true)
$$;
revoke all on function public.learning_is_owner() from public,anon;
grant execute on function public.learning_is_owner() to authenticated;
create policy "learning_courses_owner_all" on public.learning_courses for all to authenticated using(public.learning_is_owner()) with check(public.learning_is_owner());
create policy "learning_lessons_owner_all" on public.learning_lessons for all to authenticated using(public.learning_is_owner()) with check(public.learning_is_owner());
create policy "learning_exams_owner_all" on public.learning_exams for all to authenticated using(public.learning_is_owner()) with check(public.learning_is_owner());
create policy "learning_questions_owner_all" on public.learning_questions for all to authenticated using(public.learning_is_owner()) with check(public.learning_is_owner());
grant insert,update,delete on public.learning_courses,public.learning_lessons,public.learning_exams,public.learning_questions to authenticated;
grant select on public.learning_questions to authenticated;
-- No public certificate lookup by code: certificates remain private unless a separate consent-based verifier is built.
