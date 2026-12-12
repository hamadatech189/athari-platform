begin;
insert into storage.buckets(id,name,public,file_size_limit,allowed_mime_types)
values('athari-direct','athari-direct',false,50000000,array['image/jpeg','image/png','image/webp','application/pdf','audio/mpeg','audio/mp4','audio/wav','audio/x-wav','video/mp4','video/webm']) on conflict(id) do nothing;
-- Upload only into an administrator's own folder. No update or delete policy.
drop policy if exists athari_direct_insert on storage.objects;
create policy athari_direct_insert on storage.objects for insert to authenticated with check(bucket_id='athari-direct' and athari_private.is_admin() and (storage.foldername(name))[1]=auth.uid()::text and name ~ '^[0-9a-f-]+/[0-9a-f-]+\.(jpg|png|webp|pdf|mp3|m4a|wav|mp4|webm)$');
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
create or replace function athari_private.direct_visible(p_path text) returns boolean language sql stable security definer set search_path='' as $$
 select exists(select 1 from public.media_assets m cross join lateral public.archive_asset(m.id) a where m.provider='supabase' and m.bucket='athari-direct' and m.object_path=p_path)
$$;
revoke all on function athari_private.direct_visible(text) from public;
grant execute on function athari_private.direct_visible(text) to anon,authenticated;
drop policy if exists athari_direct_read on storage.objects;
create policy athari_direct_read on storage.objects for select to anon,authenticated using(bucket_id='athari-direct' and athari_private.direct_visible(name));
notify pgrst,'reload schema';
commit;
