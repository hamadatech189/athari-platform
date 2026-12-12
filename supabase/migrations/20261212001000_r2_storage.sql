begin;
-- All reservations count against the cap, including abandoned uploads. No automatic release.
create table if not exists public.r2_upload_reservations (
 user_id uuid not null references public.profiles(id), bucket text not null, object_path text not null,
 mime_type text not null, size_bytes bigint not null check(size_bytes between 1 and 50000000),
 created_at timestamptz not null default now(), asset_id uuid references public.media_assets(id),
 primary key(bucket,object_path)
);
alter table public.r2_upload_reservations enable row level security;
revoke all on public.r2_upload_reservations from public,anon,authenticated;
create or replace function public.r2_reserve_upload(p_user uuid,p_bucket text,p_path text,p_mime text,p_bytes bigint) returns void
language plpgsql security definer set search_path='' as $$
begin
 if not exists(select 1 from public.user_roles where user_id=p_user and active and role in ('OWNER','PUBLISHER')) then raise exception 'Access denied'; end if;
 if p_bucket is null or p_bucket !~ '^[a-z0-9][a-z0-9-]{1,61}[a-z0-9]$' or p_path is null or split_part(p_path,'/',1)<>p_user::text or p_path !~ '^[0-9a-f-]+/[0-9a-f-]+\.(jpg|png|webp|pdf|mp3|m4a|wav|mp4|webm)$' or p_mime is null or p_mime not in ('image/jpeg','image/png','image/webp','application/pdf','audio/mpeg','audio/mp4','audio/wav','audio/x-wav','video/mp4','video/webm') or p_bytes is null or p_bytes not between 1 and 50000000 then raise exception 'Invalid reservation'; end if;
 perform pg_advisory_xact_lock(62002612);
 if (select coalesce(sum(size_bytes),0) from public.r2_upload_reservations)+p_bytes>8000000000 then raise exception 'Storage cap reached'; end if;
 if (select count(*) from public.r2_upload_reservations)>=100000 then raise exception 'Reservation limit'; end if;
 insert into public.r2_upload_reservations(user_id,bucket,object_path,mime_type,size_bytes) values(p_user,p_bucket,p_path,p_mime,p_bytes);
end $$;
create or replace function public.r2_finish_upload(p_user uuid,p_bucket text,p_path text,p_mime text,p_bytes bigint) returns uuid
language plpgsql security definer set search_path='' as $$
declare r public.r2_upload_reservations%rowtype; aid uuid;
begin
 if not exists(select 1 from public.user_roles where user_id=p_user and active and role in ('OWNER','PUBLISHER')) then raise exception 'Access denied'; end if;
 select * into r from public.r2_upload_reservations where user_id=p_user and bucket=p_bucket and object_path=p_path for update;
 if not found or r.mime_type is distinct from p_mime or r.size_bytes is distinct from p_bytes then raise exception 'Invalid upload'; end if;
 if r.asset_id is not null then return r.asset_id; end if;
 insert into public.media_assets(created_by,provider,bucket,object_path,mime_type,size_bytes,status) values(p_user,'r2',p_bucket,p_path,p_mime,p_bytes,'Ready') returning id into aid;
 update public.r2_upload_reservations set asset_id=aid where bucket=p_bucket and object_path=p_path;
 return aid;
end $$;
revoke all on function public.r2_reserve_upload(uuid,text,text,text,bigint),public.r2_finish_upload(uuid,text,text,text,bigint) from public,anon,authenticated;
grant execute on function public.r2_reserve_upload(uuid,text,text,text,bigint),public.r2_finish_upload(uuid,text,text,text,bigint) to service_role;
create or replace function public.r2_storage_usage() returns bigint language plpgsql stable security definer set search_path='' as $$
begin if not athari_private.is_owner() then raise exception 'Access denied'; end if; return (select coalesce(sum(size_bytes),0)::bigint from public.r2_upload_reservations); end $$;
revoke all on function public.r2_storage_usage() from public,anon;
grant execute on function public.r2_storage_usage() to authenticated;
create or replace function athari_private.validate_category_cover() returns trigger language plpgsql security definer set search_path='' as $$
begin
 if new.cover_id is not null and not exists(select 1 from public.media_assets m where m.id=new.cover_id and m.status='Ready' and m.provider in ('supabase','r2') and m.mime_type in ('image/jpeg','image/png','image/webp') and (auth.uid() is null or athari_private.can_edit(m.created_by) or exists(select 1 from public.archive_asset(m.id)))) then raise exception 'Invalid category image'; end if;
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
 select i.id,i.entity_type,1,m.provider,m.bucket,m.object_path,m.mime_type,null::numeric from images i cross join lateral public.archive_asset(i.cover_id) m where m.provider in ('supabase','r2') and m.mime_type in ('image/jpeg','image/png','image/webp')
 union all select av.id,'content',2,m.provider,''::text,m.object_path,m.mime_type,null::numeric from av cross join lateral public.archive_asset(av.asset_id) m where m.provider='youtube' and m.object_path ~ '^[A-Za-z0-9_-]{11}$'
 union all select av.id,'content',2,'supabase','athari-playback',v.poster_path,'image/jpeg',v.duration_seconds from av cross join lateral public.archive_playback(av.asset_id) v where v.poster_path is not null
 union all select av.id,'content',3,'duration','','','',coalesce(v.duration_seconds,m.duration_seconds) from av cross join lateral public.archive_asset(av.asset_id) m left join lateral public.archive_playback(av.asset_id) v on true where coalesce(v.duration_seconds,m.duration_seconds) is not null;
$$;
revoke all on function public.archive_card_art(uuid[],uuid[],uuid[]) from public,anon,authenticated;
grant execute on function public.archive_card_art(uuid[],uuid[],uuid[]) to anon,authenticated;

notify pgrst,'reload schema';
commit;
