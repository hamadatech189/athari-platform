-- Web Push subscription ownership and admin delivery access.
begin;
alter table public.push_subscriptions enable row level security;
drop policy if exists push_subscriptions_own_read on public.push_subscriptions;
create policy push_subscriptions_own_read on public.push_subscriptions for select to authenticated using(user_id=auth.uid());
drop policy if exists push_subscriptions_own_insert on public.push_subscriptions;
create policy push_subscriptions_own_insert on public.push_subscriptions for insert to authenticated with check(user_id=auth.uid());
drop policy if exists push_subscriptions_own_update on public.push_subscriptions;
create policy push_subscriptions_own_update on public.push_subscriptions for update to authenticated using(user_id=auth.uid()) with check(user_id=auth.uid());
drop policy if exists push_subscriptions_own_delete on public.push_subscriptions;
create policy push_subscriptions_own_delete on public.push_subscriptions for delete to authenticated using(user_id=auth.uid());
drop policy if exists push_subscriptions_admin_read on public.push_subscriptions;
create policy push_subscriptions_admin_read on public.push_subscriptions for select to authenticated using(athari_private.admin_has_permission('notifications.manage'));
drop policy if exists push_subscriptions_admin_delete on public.push_subscriptions;
create policy push_subscriptions_admin_delete on public.push_subscriptions for delete to authenticated using(athari_private.admin_has_permission('notifications.manage'));
grant select,insert,update,delete on public.push_subscriptions to authenticated;
create or replace function public.webpush_admin_authorized()
returns boolean language sql stable security definer set search_path='' as $$
 select athari_private.admin_has_permission('notifications.manage')
$$;
revoke all on function public.webpush_admin_authorized() from public,anon;
grant execute on function public.webpush_admin_authorized() to authenticated;
create index if not exists push_subscriptions_user_idx on public.push_subscriptions(user_id,last_seen_at desc);
notify pgrst,'reload schema';
commit;
