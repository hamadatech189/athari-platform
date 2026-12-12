begin;
insert into storage.buckets(id,name,public,file_size_limit,allowed_mime_types) values ('athari-playback','athari-playback',false,50000000,array['video/mp4','audio/mpeg','image/jpeg']) on conflict(id) do nothing;
create table if not exists public.playback_variants (
 asset_id uuid primary key references public.media_assets(id) on delete restrict,
 object_path text not null unique, poster_path text unique, mime_type text not null check(mime_type in ('video/mp4','audio/mpeg')),
 size_bytes bigint not null check(size_bytes between 1 and 50000000), duration_seconds numeric not null check(duration_seconds>0),
 width integer, height integer, created_at timestamptz not null default now()
);
alter table public.playback_variants enable row level security;
revoke all on public.playback_variants from public,anon,authenticated;
alter table public.processing_jobs add column if not exists lease_token uuid;
alter table public.processing_jobs add column if not exists lease_until timestamptz;
-- New media cannot be attached/published until processing succeeds. Existing published media stays available.
create or replace function athari_private.queue_playback_before() returns trigger language plpgsql set search_path='' as $$
begin
 if new.bucket='athari-direct' and new.original_id is null and (new.mime_type like 'audio/%' or new.mime_type like 'video/%') then new.status:='Queued'; end if;
 return new;
end $$;
create or replace function athari_private.queue_playback_after() returns trigger language plpgsql security definer set search_path='' as $$
begin
 if new.bucket='athari-direct' and new.status='Queued' then insert into public.processing_jobs(asset_id,status) values(new.id,'Queued') on conflict do nothing; end if;
 return new;
end $$;
drop trigger if exists queue_playback_before on public.media_assets;
create trigger queue_playback_before before insert on public.media_assets for each row execute function athari_private.queue_playback_before();
drop trigger if exists queue_playback_after on public.media_assets;
create trigger queue_playback_after after insert on public.media_assets for each row execute function athari_private.queue_playback_after();
-- Preserve the existing registration logic, but allow idempotent retry while queued/processing/failed.
create or replace function public.register_direct_asset(p_path text) returns uuid language plpgsql security definer set search_path='' as $$
declare m jsonb; mime text; bytes bigint; aid uuid;
begin
 if not athari_private.is_admin() or p_path is null or split_part(p_path,'/',1)<>auth.uid()::text or p_path !~ '^[0-9a-f-]+/[0-9a-f-]+\.(jpg|png|webp|pdf|mp3|m4a|wav|mp4|webm)$' then raise exception 'Access denied'; end if;
 select metadata into m from storage.objects where bucket_id='athari-direct' and name=p_path;
 if not found then raise exception 'File not uploaded'; end if;
 mime:=m->>'mimetype'; bytes:=(m->>'size')::bigint;
 if mime is null or mime not in ('image/jpeg','image/png','image/webp','application/pdf','audio/mpeg','audio/mp4','audio/wav','audio/x-wav','video/mp4','video/webm') or bytes is null or bytes<1 or bytes>50000000 then raise exception 'Invalid file metadata'; end if;
 insert into public.media_assets(created_by,provider,bucket,object_path,mime_type,size_bytes,status) values(auth.uid(),'supabase','athari-direct',p_path,mime,bytes,'Ready') on conflict(provider,bucket,object_path) do nothing returning id into aid;
 if aid is null then select id into aid from public.media_assets where provider='supabase' and bucket='athari-direct' and object_path=p_path and created_by=auth.uid(); end if;
 if aid is null then raise exception 'Asset unavailable'; end if; return aid;
end $$;
revoke all on function public.register_direct_asset(text) from public,anon;
grant execute on function public.register_direct_asset(text) to authenticated;
-- One job per original at a time. Backfill existing files without interrupting playback.
insert into public.processing_jobs(asset_id,status)
select m.id,'Queued' from public.media_assets m where m.bucket='athari-direct' and m.original_id is null and m.status='Ready' and (m.mime_type like 'audio/%' or m.mime_type like 'video/%') and not exists(select 1 from public.playback_variants v where v.asset_id=m.id) and not exists(select 1 from public.processing_jobs j where j.asset_id=m.id) on conflict do nothing;
create or replace function public.media_claim_job() returns table(job_id uuid,token uuid,asset_id uuid,bucket text,object_path text,mime_type text) language plpgsql security definer set search_path='' as $$
declare j public.processing_jobs%rowtype;
begin
 with expired as (update public.processing_jobs p set status='Failed',error_message='Worker lease expired',lease_token=null,lease_until=null,updated_at=now() where p.status='Processing' and p.lease_until<now() and p.attempts>=3 returning p.asset_id) update public.media_assets m set status='Failed' where m.status<>'Ready' and m.id in (select e.asset_id from expired e);
 select p.* into j from public.processing_jobs p join public.media_assets a on a.id=p.asset_id where a.bucket='athari-direct' and a.original_id is null and (a.mime_type like 'audio/%' or a.mime_type like 'video/%') and (p.status='Queued' or (p.status='Processing' and p.lease_until<now())) and p.attempts<3 order by p.created_at limit 1 for update of p skip locked;
 if not found then return; end if;
 update public.processing_jobs p set status='Processing',attempts=p.attempts+1,lease_token=gen_random_uuid(),lease_until=now()+interval '3 hours',updated_at=now(),error_message=null where p.id=j.id returning * into j;
 update public.media_assets m set status='Processing' where m.id=j.asset_id and m.status<>'Ready';
 return query select j.id,j.lease_token,m.id,m.bucket,m.object_path,m.mime_type from public.media_assets m where m.id=j.asset_id;
end $$;
create or replace function public.media_finish_job(p_job uuid,p_token uuid,p_error text,p_duration numeric default null,p_width integer default null,p_height integer default null) returns void language plpgsql security definer set search_path='' as $$
declare j public.processing_jobs%rowtype; m public.media_assets%rowtype; path text; poster text; meta jsonb; mime text; bytes bigint;
begin
 select * into j from public.processing_jobs where id=p_job and lease_token=p_token and status='Processing' and lease_until>now() for update;
 if not found then raise exception 'Job lease expired'; end if;
 select * into m from public.media_assets where id=j.asset_id;
 if p_error is not null then
  update public.processing_jobs set status='Failed',error_message=left(p_error,300),updated_at=now(),lease_token=null,lease_until=null where id=j.id;
  update public.media_assets set status='Failed' where id=m.id and status<>'Ready'; return;
 end if;
 mime:=case when m.mime_type like 'video/%' then 'video/mp4' else 'audio/mpeg' end;
 path:=m.id::text||'/'||p_token::text||case when mime='video/mp4' then '.mp4' else '.mp3' end;
 select metadata into meta from storage.objects where bucket_id='athari-playback' and name=path;
 bytes:=(meta->>'size')::bigint;
 if bytes is null or bytes not between 1 and 50000000 or meta->>'mimetype' is distinct from mime or p_duration is null or p_duration<=0 then raise exception 'Invalid playback file'; end if;
 if mime='video/mp4' then
  poster:=m.id::text||'/'||p_token::text||'.jpg';
  if not exists(select 1 from storage.objects where bucket_id='athari-playback' and name=poster and metadata->>'mimetype'='image/jpeg') or p_width is null or p_height is null or p_width<=0 or p_height<=0 then raise exception 'Invalid video metadata'; end if;
 end if;
 insert into public.playback_variants(asset_id,object_path,poster_path,mime_type,size_bytes,duration_seconds,width,height) values(m.id,path,poster,mime,bytes,p_duration,p_width,p_height) on conflict(asset_id) do update set object_path=excluded.object_path,poster_path=excluded.poster_path,mime_type=excluded.mime_type,size_bytes=excluded.size_bytes,duration_seconds=excluded.duration_seconds,width=excluded.width,height=excluded.height;
 update public.media_assets set status='Ready',duration_seconds=p_duration,width=coalesce(p_width,width),height=coalesce(p_height,height) where id=m.id;
 update public.processing_jobs set status='Ready',error_message=null,updated_at=now(),lease_token=null,lease_until=null where id=j.id;
end $$;
revoke all on function public.media_claim_job() from public,anon,authenticated;
revoke all on function public.media_finish_job(uuid,uuid,text,numeric,integer,integer) from public,anon,authenticated;
grant execute on function public.media_claim_job() to service_role;
grant execute on function public.media_finish_job(uuid,uuid,text,numeric,integer,integer) to service_role;
create or replace function public.media_job_status(p_asset uuid,p_retry boolean default false) returns text language plpgsql security definer set search_path='' as $$
declare m public.media_assets%rowtype;
begin
 select * into m from public.media_assets where id=p_asset;
 if not found or not athari_private.is_admin() or not athari_private.can_edit(m.created_by) then raise exception 'Access denied'; end if;
 if p_retry then
  update public.processing_jobs set status='Queued',attempts=0,error_message=null,lease_token=null,lease_until=null,updated_at=now() where asset_id=m.id and (status='Failed' or (status='Processing' and lease_until<now() and attempts>=3));
  if found then update public.media_assets set status='Queued' where id=m.id and status<>'Ready'; m.status:=case when m.status='Ready' then 'Ready'::public.media_status else 'Queued'::public.media_status end; end if;
 end if;
 return m.status::text;
end $$;
revoke all on function public.media_job_status(uuid,boolean) from public,anon;
grant execute on function public.media_job_status(uuid,boolean) to authenticated;
create or replace function public.archive_playback(p_asset uuid) returns table(object_path text,poster_path text,mime_type text,size_bytes bigint,duration_seconds numeric,width integer,height integer) language sql stable security definer set search_path='' as $$
 select v.object_path,v.poster_path,v.mime_type,v.size_bytes,v.duration_seconds,v.width,v.height from public.playback_variants v where v.asset_id=p_asset and exists(select 1 from public.archive_asset(p_asset));
$$;
revoke all on function public.archive_playback(uuid) from public;
grant execute on function public.archive_playback(uuid) to anon,authenticated;
create or replace function athari_private.playback_visible(p_path text) returns boolean language sql stable security definer set search_path='' as $$
 select exists(select 1 from public.playback_variants v where (v.object_path=p_path or v.poster_path=p_path) and exists(select 1 from public.archive_asset(v.asset_id)));
$$;
revoke all on function athari_private.playback_visible(text) from public;
grant execute on function athari_private.playback_visible(text) to anon,authenticated;
drop policy if exists athari_playback_read on storage.objects;
create policy athari_playback_read on storage.objects for select to anon,authenticated using(bucket_id='athari-playback' and athari_private.playback_visible(name));
notify pgrst,'reload schema';
commit;
