begin;
alter table public.categories add column if not exists cover_id uuid references public.media_assets(id) on delete restrict;
create or replace function athari_private.validate_category_cover() returns trigger language plpgsql security definer set search_path='' as $$
begin
 if new.cover_id is not null and not exists(select 1 from public.media_assets m where m.id=new.cover_id and m.status='Ready' and m.provider='supabase' and m.mime_type in ('image/jpeg','image/png','image/webp') and (auth.uid() is null or athari_private.can_edit(m.created_by) or exists(select 1 from public.archive_asset(m.id)))) then raise exception 'Invalid category image'; end if;
 return new;
end $$;
drop trigger if exists category_cover_check on public.categories;
create trigger category_cover_check before insert or update of cover_id on public.categories for each row execute function athari_private.validate_category_cover();
revoke all on function athari_private.validate_category_cover() from public,anon,authenticated;
drop trigger if exists series_cover_check on public.scientific_series;
create trigger series_cover_check before insert or update of cover_id on public.scientific_series for each row execute function athari_private.validate_category_cover();
create or replace function public.archive_asset(asset uuid) returns table(provider text,bucket text,object_path text,mime_type text,size_bytes bigint,duration_seconds numeric,width integer,height integer)
language sql stable security definer set search_path='' as $$
 select m.provider,m.bucket,m.object_path,m.mime_type,m.size_bytes,m.duration_seconds,m.width,m.height from public.media_assets m where m.id=asset and m.status='Ready' and (
 exists(select 1 from public.content_items c where c.status='Published' and c.deleted_at is null and (c.published_at is null or c.published_at<=now()) and (c.cover_id=m.id or exists(select 1 from public.audio_lessons a where a.content_id=c.id and a.asset_id=m.id) or exists(select 1 from public.video_lessons a where a.content_id=c.id and a.asset_id=m.id) or exists(select 1 from public.books a where a.content_id=c.id and a.asset_id=m.id) or exists(select 1 from public.daawa_clips a where a.content_id=c.id and a.asset_id=m.id) or exists(select 1 from public.fatwas a where a.content_id=c.id and a.attachment_id=m.id))) or exists(select 1 from public.scientific_series s where s.status='Published' and s.deleted_at is null and s.cover_id=m.id) or exists(select 1 from public.categories cat where cat.cover_id=m.id and m.mime_type in ('image/jpeg','image/png','image/webp')));
$$;

-- Read card artwork in one RPC per group. Do not expose unpublished content or original AV URLs.
create or replace function public.archive_card_art(p_content uuid[], p_series uuid[], p_categories uuid[])
returns table(entity_id uuid, entity_type text, priority integer, provider text, bucket text, object_path text, mime_type text, duration_seconds numeric)
language sql stable security invoker set search_path='' as $$
 with published as (
   select c.id,c.cover_id,c.kind from public.content_items c
   where c.id=any(coalesce(p_content,'{}'::uuid[])) and c.status='Published' and c.deleted_at is null and (c.published_at is null or c.published_at<=now())
   limit 100
 ), images as (
   select c.id,'content'::text as entity_type,c.cover_id from published c where c.cover_id is not null
   union all select s.id,'series',s.cover_id from public.scientific_series s where s.id=any(coalesce(p_series,'{}'::uuid[])) and s.status='Published' and s.deleted_at is null and s.cover_id is not null
   union all select c.id,'category',c.cover_id from public.categories c where c.id=any(coalesce(p_categories,'{}'::uuid[])) and c.cover_id is not null
 ), av as (
   select p.id,a.asset_id from published p join public.audio_lessons a on a.content_id=p.id where p.kind='audio'
   union all select p.id,v.asset_id from published p join public.video_lessons v on v.content_id=p.id where p.kind='video'
   union all select p.id,d.asset_id from published p join public.daawa_clips d on d.content_id=p.id where p.kind='clip'
 )
 select i.id,i.entity_type,1,m.provider,m.bucket,m.object_path,m.mime_type,null::numeric from images i cross join lateral public.archive_asset(i.cover_id) m where m.provider='supabase' and m.mime_type in ('image/jpeg','image/png','image/webp')
 union all select av.id,'content',2,m.provider,''::text,m.object_path,m.mime_type,null::numeric from av cross join lateral public.archive_asset(av.asset_id) m where m.provider='youtube' and m.object_path ~ '^[A-Za-z0-9_-]{11}$'
 union all select av.id,'content',2,'supabase','athari-playback',v.poster_path,'image/jpeg',v.duration_seconds from av cross join lateral public.archive_playback(av.asset_id) v where v.poster_path is not null
 union all select av.id,'content',3,'duration','','','',coalesce(v.duration_seconds,m.duration_seconds) from av cross join lateral public.archive_asset(av.asset_id) m left join lateral public.archive_playback(av.asset_id) v on true where coalesce(v.duration_seconds,m.duration_seconds) is not null;
$$;
revoke all on function public.archive_card_art(uuid[],uuid[],uuid[]) from public,anon,authenticated;
grant execute on function public.archive_card_art(uuid[],uuid[],uuid[]) to anon,authenticated;
-- No new bucket or public write permission. Existing athari_direct_read calls archive_asset.
notify pgrst,'reload schema';
commit;
