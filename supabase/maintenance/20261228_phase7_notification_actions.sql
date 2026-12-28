create function public.admin_unread_notifications() returns bigint
language sql stable security definer set search_path='' as $$
select count(*) from public.admin_notifications n where athari_private.course_staff(n.target_permission)
and not exists(select 1 from public.admin_notification_reads r where r.notification_id=n.id and r.user_id=(select auth.uid()))
$$;
create function public.admin_mark_notifications_read(p_notification uuid default null) returns void
language sql security definer set search_path='' as $$
insert into public.admin_notification_reads(notification_id,user_id)
select n.id,(select auth.uid()) from public.admin_notifications n where (p_notification is null or n.id=p_notification) and athari_private.course_staff(n.target_permission)
on conflict(notification_id,user_id) do nothing
$$;
revoke all on function public.admin_unread_notifications(),public.admin_mark_notifications_read(uuid) from public,anon,authenticated;
grant execute on function public.admin_unread_notifications(),public.admin_mark_notifications_read(uuid) to authenticated;
