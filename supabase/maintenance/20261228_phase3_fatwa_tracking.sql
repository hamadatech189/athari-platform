-- Existing questions unchanged. Guest tracking uses a random bearer secret, stored only as SHA-256.
alter table public.fatwa_submissions add column tracking_hash text
 check (tracking_hash is null or tracking_hash ~ '^[a-f0-9]{64}$');
create unique index fatwa_tracking_hash_unique on public.fatwa_submissions(tracking_hash) where tracking_hash is not null;
grant insert(tracking_hash) on public.fatwa_submissions to anon,authenticated;
alter table public.fatwa_submissions drop constraint fatwa_submissions_status_check;
alter table public.fatwa_submissions add constraint fatwa_submissions_status_check
 check (status in ('pending','in_review','needs_info','answered','published','rejected','closed'));
create function public.fatwa_tracking_status(p_tracking_hash text)
returns table(status text, answer text, created_at timestamptz)
language sql stable security definer set search_path=''
as $$
select f.status,case when f.status in ('answered','published','needs_info') then f.answer else null end,f.created_at
from public.fatwa_submissions f
where p_tracking_hash ~ '^[a-f0-9]{64}$' and f.tracking_hash=p_tracking_hash
limit 1
$$;
revoke all on function public.fatwa_tracking_status(text) from public,anon,authenticated;
grant execute on function public.fatwa_tracking_status(text) to anon,authenticated;
