-- Supabase managed pg_cron: expiry continues even if the learner closes the browser.
-- Client and every save RPC still enforce the exact deadline independently.
create extension if not exists pg_cron with schema pg_catalog;
grant usage on schema cron to postgres;
grant all privileges on all tables in schema cron to postgres;
create function athari_private.close_expired_assessment_batch() returns integer
language plpgsql security definer set search_path='' as $$
declare r record;n int:=0;
begin
 if not pg_try_advisory_xact_lock(879121) then return 0;end if;
 for r in select id from public.assessment_attempts where status='in_progress' and deadline<=clock_timestamp() order by deadline limit 200 for update skip locked loop
  perform athari_private.finalize_assessment(r.id);n:=n+1;
 end loop;
 return n;
end $$;
revoke all on function athari_private.close_expired_assessment_batch() from public,anon,authenticated;
select cron.schedule('athari-close-expired-assessments','* * * * *','select athari_private.close_expired_assessment_batch()');
