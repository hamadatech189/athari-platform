-- Read-only checks; execute as postgres in SQL Editor.
select not exists(select 1 from pg_trigger where tgrelid='public.media_assets'::regclass and tgname in ('queue_playback_before','queue_playback_after')) as local_queue_disabled,
 not has_function_privilege('anon','public.register_youtube_asset(text)','EXECUTE') as anon_cannot_register,
 has_function_privilege('authenticated','public.register_youtube_asset(text)','EXECUTE') as authenticated_rpc_available;
-- Check the authenticated caller's administrative role in the UI; a normal user must be refused.
