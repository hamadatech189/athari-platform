-- Run only after 20261220000100_student_rewards_ledger.sql succeeds.
do $$
declare
  missing text[] := array[]::text[];
begin
  if to_regclass('public.student_reward_ledger') is null then
    missing := array_append(missing,'student_reward_ledger table');
  end if;
  if not exists (
    select 1 from pg_policies
    where schemaname='public' and tablename='student_reward_ledger'
      and policyname='student_reward_ledger_own_read'
      and cmd='SELECT'
  ) then
    missing := array_append(missing,'own-read RLS policy');
  end if;
  if not exists (select 1 from pg_trigger where tgname='reward_lesson_completion' and not tgisinternal) then
    missing := array_append(missing,'lesson completion trigger');
  end if;
  if not exists (select 1 from pg_trigger where tgname='reward_assessment_pass' and not tgisinternal) then
    missing := array_append(missing,'assessment pass trigger');
  end if;
  if not exists (select 1 from pg_trigger where tgname='reward_favorite_added' and not tgisinternal) then
    missing := array_append(missing,'favorite trigger');
  end if;
  if not exists (select 1 from pg_trigger where tgname='reward_certificate_issued' and not tgisinternal) then
    missing := array_append(missing,'certificate trigger');
  end if;
  if cardinality(missing)>0 then
    raise exception 'PHASE_14_REWARDS_CHECKS_FAILED: %', array_to_string(missing,', ');
  end if;
  raise notice 'PHASE_14_REWARDS_CHECKS_PASSED';
end $$;
