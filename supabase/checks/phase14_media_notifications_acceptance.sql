do $$
begin
  if to_regclass('public.notification_preferences') is null then
    raise exception 'Missing notification_preferences';
  end if;
  if to_regclass('public.user_notifications') is null then
    raise exception 'Missing user_notifications';
  end if;
  if to_regprocedure('public.admin_media_usage(uuid[])') is null then
    raise exception 'Missing admin_media_usage';
  end if;
  if not exists(select 1 from pg_trigger where tgname='notify_published_content' and not tgisinternal) then
    raise exception 'Missing content notification trigger';
  end if;
  if not exists(select 1 from pg_trigger where tgname='notify_published_series' and not tgisinternal) then
    raise exception 'Missing series notification trigger';
  end if;
  if not exists(select 1 from pg_trigger where tgname='notify_live_stream_start' and not tgisinternal) then
    raise exception 'Missing live notification trigger';
  end if;
  if not exists(select 1 from pg_policies where schemaname='public' and tablename='user_notifications' and policyname='read_own_notifications') then
    raise exception 'Missing private notification policy';
  end if;
  if not exists(select 1 from pg_policies where schemaname='public' and tablename='notification_preferences' and policyname='own_notification_preferences') then
    raise exception 'Missing private preference policy';
  end if;
  if not exists(select 1 from information_schema.columns where table_schema='public' and table_name='user_notifications' and column_name='read_at') then
    raise exception 'Missing read marker';
  end if;
end $$;
select 'PHASE_14_MEDIA_NOTIFICATIONS_CHECKS_PASSED' as result;
