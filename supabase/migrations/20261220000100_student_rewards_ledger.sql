-- Phase 14: idempotent student achievement points ledger.
-- Additive only: preserves all existing student, course, assessment and library data.

create table if not exists public.student_reward_ledger (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  event_type text not null check (event_type in (
    'lesson_completed','assessment_passed','favorite_added','certificate_issued'
  )),
  source_id uuid not null,
  points integer not null check (points > 0 and points <= 100),
  created_at timestamptz not null default now(),
  unique (user_id, event_type, source_id)
);

create index if not exists student_reward_ledger_user_created_idx
  on public.student_reward_ledger(user_id, created_at desc);

alter table public.student_reward_ledger enable row level security;
revoke all on public.student_reward_ledger from public, anon, authenticated;
grant select on public.student_reward_ledger to authenticated;

drop policy if exists student_reward_ledger_own_read on public.student_reward_ledger;
create policy student_reward_ledger_own_read
  on public.student_reward_ledger
  for select to authenticated
  using (user_id = (select auth.uid()));

create or replace function athari_private.add_student_reward(
  p_user_id uuid,
  p_event_type text,
  p_source_id uuid,
  p_points integer
) returns void
language plpgsql
security definer
set search_path = ''
as $$
begin
  if p_user_id is null or p_source_id is null
     or p_event_type not in (
       'lesson_completed','assessment_passed','favorite_added','certificate_issued'
     )
     or p_points not between 1 and 100 then
    return;
  end if;

  insert into public.student_reward_ledger(user_id,event_type,source_id,points)
  values(p_user_id,p_event_type,p_source_id,p_points)
  on conflict (user_id,event_type,source_id) do nothing;
end;
$$;

revoke all on function athari_private.add_student_reward(uuid,text,uuid,integer)
  from public, anon, authenticated;

create or replace function athari_private.reward_lesson_completion()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.completed is true
     and (tg_op = 'INSERT' or old.completed is distinct from true) then
    perform athari_private.add_student_reward(new.user_id,'lesson_completed',new.lesson_id,5);
  end if;
  return new;
end;
$$;

drop trigger if exists reward_lesson_completion on public.course_lesson_progress;
create trigger reward_lesson_completion
  after insert or update of completed on public.course_lesson_progress
  for each row execute function athari_private.reward_lesson_completion();

create or replace function athari_private.reward_assessment_pass()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if new.status = 'graded' and new.passed is true
     and (tg_op = 'INSERT'
          or old.status is distinct from 'graded'
          or old.passed is distinct from true) then
    perform athari_private.add_student_reward(new.user_id,'assessment_passed',new.id,10);
  end if;
  return new;
end;
$$;

drop trigger if exists reward_assessment_pass on public.assessment_attempts;
create trigger reward_assessment_pass
  after insert or update of status, passed on public.assessment_attempts
  for each row execute function athari_private.reward_assessment_pass();

create or replace function athari_private.reward_favorite_added()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform athari_private.add_student_reward(new.user_id,'favorite_added',new.content_id,2);
  return new;
end;
$$;

drop trigger if exists reward_favorite_added on public.favorites;
create trigger reward_favorite_added
  after insert on public.favorites
  for each row execute function athari_private.reward_favorite_added();

create or replace function athari_private.reward_certificate_issued()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  perform athari_private.add_student_reward(new.user_id,'certificate_issued',new.id,20);
  return new;
end;
$$;

drop trigger if exists reward_certificate_issued on public.course_certificates;
create trigger reward_certificate_issued
  after insert on public.course_certificates
  for each row execute function athari_private.reward_certificate_issued();

revoke all on function athari_private.reward_lesson_completion() from public,anon,authenticated;
revoke all on function athari_private.reward_assessment_pass() from public,anon,authenticated;
revoke all on function athari_private.reward_favorite_added() from public,anon,authenticated;
revoke all on function athari_private.reward_certificate_issued() from public,anon,authenticated;

comment on table public.student_reward_ledger is
  'Append-only student achievement points; rows are created only by trusted database triggers.';
comment on column public.student_reward_ledger.source_id is
  'The source lesson, assessment attempt, favorite content or certificate ID; unique per event to prevent duplicate awards.';
