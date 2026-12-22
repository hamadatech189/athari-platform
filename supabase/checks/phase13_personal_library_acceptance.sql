do $$
begin
  if to_regclass('public.media_progress') is null then raise exception 'Missing media_progress'; end if;
  if to_regclass('public.library_lists') is null then raise exception 'Missing library_lists'; end if;
  if to_regclass('public.library_list_items') is null then raise exception 'Missing library_list_items'; end if;
  if not exists(select 1 from pg_policies where schemaname='public' and tablename='media_progress' and policyname='own_media_progress') then
    raise exception 'Missing media progress ownership policy';
  end if;
  if not exists(select 1 from pg_policies where schemaname='public' and tablename='library_lists' and policyname='own_library_lists') then
    raise exception 'Missing private list ownership policy';
  end if;
  if not exists(select 1 from pg_policies where schemaname='public' and tablename='library_list_items' and policyname='own_library_list_items_insert') then
    raise exception 'Missing private list item policy';
  end if;
  if not exists(select 1 from pg_proc p join pg_namespace n on n.oid=p.pronamespace
    where n.nspname='public' and p.proname='archive_search') then
    raise exception 'Missing unified archive search';
  end if;
  if not exists(select 1 from pg_trigger where tgname='guard_library_list' and not tgisinternal) then
    raise exception 'Missing library list guard';
  end if;
  if not exists(select 1 from pg_trigger where tgname='guard_library_list_item' and not tgisinternal) then
    raise exception 'Missing library list guard';
  end if;
end $$;
select 'PHASE_13_PERSONAL_LIBRARY_CHECKS_PASSED' as result;
