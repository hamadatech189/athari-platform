select exists(select 1 from information_schema.columns where table_schema='public' and table_name='categories' and column_name='cover_id') as category_cover_exists, exists(select 1 from pg_trigger where tgname='category_cover_check' and not tgisinternal) as category_cover_validated, not has_table_privilege('anon','public.categories','UPDATE') as anonymous_cannot_update, not has_table_privilege('anon','public.favorites','SELECT') as favorites_private, exists(select 1 from pg_proc p join pg_namespace n on n.oid=p.pronamespace where n.nspname='public' and p.proname='archive_card_art' and not p.prosecdef) as artwork_rpc_invoker;
begin;
set local role anon;
select * from public.archive_search('',null,null,true,0,10);
select * from public.archive_card_art(array(select id from public.content_items where status='Published' and deleted_at is null limit 10),array(select id from public.scientific_series where status='Published' and deleted_at is null limit 10),array(select id from public.categories limit 10));
rollback;
