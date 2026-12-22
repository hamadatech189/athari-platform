-- Restore public identity images while preserving existing publication and asset checks.
-- Apply only after backup and validation against an isolated database.
begin;
create or replace function public.archive_asset(asset uuid)
returns table(provider text,bucket text,object_path text,mime_type text,size_bytes bigint,duration_seconds numeric,width integer,height integer)
language sql stable security definer set search_path='' as $$
  select m.provider,m.bucket,m.object_path,m.mime_type,m.size_bytes,m.duration_seconds,m.width,m.height
  from public.media_assets m
  where m.id=asset and m.status='Ready' and (
    exists(
      select 1 from public.content_items c
      where c.status='Published' and c.deleted_at is null
        and (c.published_at is null or c.published_at<=now())
        and (
          c.cover_id=m.id
          or exists(select 1 from public.audio_lessons a where a.content_id=c.id and a.asset_id=m.id)
          or exists(select 1 from public.video_lessons v where v.content_id=c.id and v.asset_id=m.id)
          or exists(select 1 from public.books b where b.content_id=c.id and b.asset_id=m.id)
          or exists(select 1 from public.daawa_clips d where d.content_id=c.id and d.asset_id=m.id)
          or exists(select 1 from public.fatwas f where f.content_id=c.id and f.attachment_id=m.id)
          or exists(select 1 from public.transcripts t where t.content_id=c.id and (t.pdf_asset_id=m.id or t.audio_asset_id=m.id))
        )
    )
    or exists(select 1 from public.scientific_series s where s.status='Published' and s.deleted_at is null and s.cover_id=m.id)
    or exists(select 1 from public.categories cat where cat.cover_id=m.id and m.mime_type in ('image/jpeg','image/png','image/webp'))
    or (m.provider in ('supabase','r2') and m.mime_type in ('image/jpeg','image/png','image/webp') and exists(select 1 from public.site_settings s where s.key='site_identity' and s.is_public and m.id::text in (s.value->>'logo_id',s.value->>'hero_id')))
  );
$$;
revoke all on function public.archive_asset(uuid) from public;
grant execute on function public.archive_asset(uuid) to anon,authenticated;
commit;
