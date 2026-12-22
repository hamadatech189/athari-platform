-- Prepared for staging only. Requires the earlier learning migrations.
-- Protect published exam questions from post-attempt answer-key changes.
create or replace function public.learning_lock_published_questions()
returns trigger language plpgsql security invoker set search_path='' as $$
declare v_exam uuid;v_status text;
begin
 v_exam:=case when tg_op='DELETE' then old.exam_id else new.exam_id end;
 select status into v_status from public.learning_exams where id=v_exam;
 if v_status is distinct from 'Draft' or exists(
  select 1 from public.learning_attempts a where a.exam_id=v_exam
 ) then
  raise exception 'Questions are locked after publication or first attempt';
 end if;
 if tg_op='UPDATE' and new.exam_id<>old.exam_id then
  select status into v_status from public.learning_exams where id=new.exam_id;
  if v_status is distinct from 'Draft' or exists(select 1 from public.learning_attempts a where a.exam_id=new.exam_id) then raise exception 'Target exam must be an unused draft';end if;
 end if;
 if tg_op='DELETE' then return old;end if;
 return new;
end $$;
drop trigger if exists learning_questions_draft_only on public.learning_questions;
create trigger learning_questions_draft_only before insert or update or delete on public.learning_questions
for each row execute function public.learning_lock_published_questions();

create table if not exists public.learning_admin_audit (
 id bigint generated always as identity primary key,
 actor_id uuid references auth.users(id) on delete set null,
 entity_table text not null check(entity_table in ('learning_courses','learning_lessons','learning_exams','learning_questions')),
 entity_id uuid,
 operation text not null check(operation in ('INSERT','UPDATE','DELETE')),
 happened_at timestamptz not null default now()
);
create index if not exists learning_admin_audit_recent_idx on public.learning_admin_audit(happened_at desc);
alter table public.learning_admin_audit enable row level security;
create policy "learning_audit_owner_read" on public.learning_admin_audit for select to authenticated using(public.learning_is_owner());
grant select on public.learning_admin_audit to authenticated;
revoke insert,update,delete on public.learning_admin_audit from anon,authenticated;
create or replace function public.learning_record_admin_audit()
returns trigger language plpgsql security definer set search_path='' as $$
begin
 insert into public.learning_admin_audit(actor_id,entity_table,entity_id,operation)
 values(auth.uid(),tg_table_name,case when tg_op='DELETE' then old.id else new.id end,tg_op);
 if tg_op='DELETE' then return old;end if;
 return new;
end $$;
revoke all on function public.learning_record_admin_audit() from public,anon,authenticated;
drop trigger if exists learning_courses_audit on public.learning_courses;
create trigger learning_courses_audit after insert or update or delete on public.learning_courses for each row execute function public.learning_record_admin_audit();
drop trigger if exists learning_lessons_audit on public.learning_lessons;
create trigger learning_lessons_audit after insert or update or delete on public.learning_lessons for each row execute function public.learning_record_admin_audit();
drop trigger if exists learning_exams_audit on public.learning_exams;
create trigger learning_exams_audit after insert or update or delete on public.learning_exams for each row execute function public.learning_record_admin_audit();
drop trigger if exists learning_questions_audit on public.learning_questions;
create trigger learning_questions_audit after insert or update or delete on public.learning_questions for each row execute function public.learning_record_admin_audit();

-- An exam with submitted attempts may not be reset to Draft to bypass question locks.
create or replace function public.learning_guard_exam_status()
returns trigger language plpgsql security invoker set search_path='' as $$
begin
 if tg_op='UPDATE' and new.status='Draft' and old.status<>'Draft'
 and exists(select 1 from public.learning_attempts a where a.exam_id=old.id) then
  raise exception 'Cannot reopen an exam with submitted attempts as draft';
 end if;
 return new;
end $$;
drop trigger if exists learning_exam_status_guard on public.learning_exams;
create trigger learning_exam_status_guard before update on public.learning_exams
for each row execute function public.learning_guard_exam_status();

-- The owner needs visibility into exam attempt existence for safe authoring decisions.
create policy "learning_attempts_owner_audit_read" on public.learning_attempts
for select to authenticated using(public.learning_is_owner());
