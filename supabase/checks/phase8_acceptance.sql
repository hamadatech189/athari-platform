-- Non-destructive audit. Uses actual roles under a transaction; creates no fixtures.
begin;
do $$
declare missing text;
begin
 select string_agg(t,', ') into missing from unnest(array['profiles','user_roles','categories','tags','media_assets','content_items','scientific_series','series_episodes','episode_content','content_tags','audio_lessons','video_lessons','books','transcripts','daawa_clips','fatwas','site_settings','content_views','favorites','processing_jobs','audit_logs','r2_upload_reservations','playback_variants']) t where not exists(select 1 from pg_class c join pg_namespace n on n.oid=c.relnamespace where n.nspname='public' and c.relname=t and c.relrowsecurity);
 if missing is not null then raise exception 'RLS missing: %',missing; end if;
 if has_table_privilege('anon','public.profiles','SELECT') or has_table_privilege('anon','public.user_roles','SELECT') or has_table_privilege('anon','public.audit_logs','SELECT') or has_table_privilege('anon','public.favorites','SELECT') then raise exception 'Anonymous private table access'; end if;
 if has_table_privilege('authenticated','public.user_roles','INSERT,UPDATE,DELETE') then raise exception 'Direct role mutation privilege'; end if;
 if has_function_privilege('anon','public.r2_reserve_upload(uuid,text,text,text,bigint)','EXECUTE') or has_function_privilege('authenticated','public.r2_reserve_upload(uuid,text,text,text,bigint)','EXECUTE') or has_function_privilege('anon','public.r2_finish_upload(uuid,text,text,text,bigint)','EXECUTE') or has_function_privilege('authenticated','public.r2_finish_upload(uuid,text,text,text,bigint)','EXECUTE') then raise exception 'R2 service-only privilege exposed'; end if;
 if exists(select 1 from storage.buckets where id in ('athari-direct','athari-playback') and public) then raise exception 'Private media bucket is public'; end if;
 if not exists(select 1 from pg_policies where schemaname='public' and tablename='content_items' and policyname='read_content' and qual like '%published_at%') then raise exception 'Publication scheduling policy missing'; end if;
end $$;
-- Save real owner ID in transaction-local setting, never expose it in output.
select set_config('athari.test_owner',coalesce((select user_id::text from public.user_roles where role='OWNER' and active limit 1),''),true) is not null as owner_test_prepared;
set local role anon;
select set_config('request.jwt.claims','{"role":"anon"}',true),set_config('request.jwt.claim.sub','',true);
do $$ begin
 if athari_private.is_admin() then raise exception 'Anonymous admin access'; end if;
 if exists(select 1 from public.content_items where status<>'Published' or deleted_at is not null or published_at>now()) then raise exception 'Anonymous content leak'; end if;
 if exists(select 1 from public.scientific_series where status<>'Published' or deleted_at is not null) then raise exception 'Anonymous series leak'; end if;
end $$;
reset role;
set local role authenticated;
select set_config('request.jwt.claim.sub','00000000-0000-4000-8000-000000000000',true),set_config('request.jwt.claims','{"sub":"00000000-0000-4000-8000-000000000000","role":"authenticated","aal":"aal2","user_metadata":{"role":"OWNER"}}',true);
do $$ begin
 if athari_private.is_admin() then raise exception 'Metadata role escalation'; end if;
 if exists(select 1 from public.profiles) or exists(select 1 from public.audit_logs) or exists(select 1 from public.favorites) then raise exception 'Unrelated user data visible'; end if;
end $$;
do $$ declare who text:=current_setting('athari.test_owner'); begin
 if who='' then raise exception 'No active OWNER; complete owner bootstrap before launch'; end if;
 perform set_config('request.jwt.claim.sub',who,true);
 perform set_config('request.jwt.claims',json_build_object('sub',who,'role','authenticated','aal','aal1')::text,true);
 if athari_private.is_admin() then raise exception 'Owner MFA bypass'; end if;
 perform set_config('request.jwt.claims',json_build_object('sub',who,'role','authenticated','aal','aal2')::text,true);
 if not athari_private.is_owner() then raise exception 'Owner with MFA denied'; end if;
end $$;
reset role;
rollback;
select 'PHASE_8_SECURITY_CHECKS_PASSED' as result;
