begin;
-- Preserve original assets and completed variants. No local worker is required.
drop trigger if exists queue_playback_before on public.media_assets;
drop trigger if exists queue_playback_after on public.media_assets;
-- External videos do not have a known local file size.
alter table public.media_assets alter column size_bytes drop not null;
alter table public.media_assets add constraint youtube_asset_shape check (
 (provider='youtube' and bucket=created_by::text and object_path ~ '^[A-Za-z0-9_-]{11}$' and mime_type='video/youtube' and size_bytes is null)
 or (provider<>'youtube' and size_bytes is not null and size_bytes>0)
);
create or replace function public.register_youtube_asset(p_video_id text) returns uuid
language plpgsql security definer set search_path='' as $$
declare aid uuid;
begin
 if not athari_private.is_admin() or auth.uid() is null then raise exception 'Access denied'; end if;
 if p_video_id is null or p_video_id !~ '^[A-Za-z0-9_-]{11}$' then raise exception 'Invalid YouTube ID'; end if;
 insert into public.media_assets(created_by,provider,bucket,object_path,mime_type,size_bytes,status)
 values(auth.uid(),'youtube',auth.uid()::text,p_video_id,'video/youtube',null,'Ready')
 on conflict(provider,bucket,object_path) do nothing returning id into aid;
 if aid is null then select id into aid from public.media_assets where provider='youtube' and bucket=auth.uid()::text and object_path=p_video_id and created_by=auth.uid(); end if;
 if aid is null then raise exception 'Invalid YouTube asset'; end if;
 return aid;
end $$;
revoke all on function public.register_youtube_asset(text) from public,anon,authenticated;
grant execute on function public.register_youtube_asset(text) to authenticated;
-- Old queued files can use their original only when stored metadata agrees; no content is published here.
update public.media_assets a set status='Ready'
from storage.objects o
where a.provider='supabase' and a.bucket='athari-direct' and a.status='Queued'
 and o.bucket_id=a.bucket and o.name=a.object_path
 and o.metadata->>'mimetype'=a.mime_type and o.metadata->>'size'=a.size_bytes::text;
-- Restore direct registration without depending on an FFmpeg worker.
create or replace function public.register_direct_asset(p_path text) returns uuid language plpgsql security definer set search_path='' as $$
declare m jsonb; mime text; bytes bigint; aid uuid;
begin
 if not athari_private.is_admin() or p_path is null or split_part(p_path,'/',1)<>auth.uid()::text or p_path !~ '^[0-9a-f-]+/[0-9a-f-]+\.(jpg|png|webp|pdf|mp3|m4a|wav|mp4|webm)$' then raise exception 'Access denied'; end if;
 select metadata into m from storage.objects where bucket_id='athari-direct' and name=p_path;
 if not found then raise exception 'File not uploaded'; end if;
 mime:=m->>'mimetype'; bytes:=(m->>'size')::bigint;
 if mime is null or mime not in ('image/jpeg','image/png','image/webp','application/pdf','audio/mpeg','audio/mp4','audio/wav','audio/x-wav','video/mp4','video/webm') or bytes is null or bytes<1 or bytes>50000000 then raise exception 'Invalid file metadata'; end if;
 insert into public.media_assets(created_by,provider,bucket,object_path,mime_type,size_bytes,status) values(auth.uid(),'supabase','athari-direct',p_path,mime,bytes,'Ready') on conflict(provider,bucket,object_path) do nothing returning id into aid;
 if aid is null then select id into aid from public.media_assets where provider='supabase' and bucket='athari-direct' and object_path=p_path and created_by=auth.uid() and status='Ready'; end if;
 if aid is null then raise exception 'Asset unavailable'; end if; return aid;
end $$;
revoke all on function public.register_direct_asset(text) from public,anon;
grant execute on function public.register_direct_asset(text) to authenticated;
notify pgrst,'reload schema';
commit;
