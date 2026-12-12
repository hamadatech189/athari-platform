begin;
-- Specialized search: anonymous invoker, explicit visibility, bounded inputs.
create or replace function public.fatwa_search(p_q text,p_category uuid default null,p_newest boolean default false,p_offset integer default 0,p_size integer default 12)
returns table(id uuid,kind text,title text,slug text,summary text,published_at timestamptz,score real)
language sql stable security invoker set search_path='' as $$
 with input as (select public.normalize_arabic(left(coalesce(p_q,''),200)) q),
 tokens as (select distinct lexeme from input cross join lateral unnest(tsvector_to_array(to_tsvector('simple',q))) lexeme where length(lexeme)>1 and lexeme not in ('ما','هل','حكم','كيف','ماذا','عن','في','من','على','علي','هو','هي','هذا','هذه','ذلك','الشيخ','سؤال','فتوي','الفتوي','فتوى','الفتوى')),
 queries as (select q,plainto_tsquery('simple',q) exact,coalesce((select to_tsquery('simple',string_agg(quote_literal(lexeme),' | ')) from tokens),plainto_tsquery('simple','')) broad from input),
 docs as (select c.id,c.slug,c.published_at,c.category_id,f.question title,coalesce(nullif(c.summary,''),left(f.answer,220)) summary,
 setweight(to_tsvector('simple',public.normalize_arabic(f.question||' '||c.title)),'A') || setweight(to_tsvector('simple',public.normalize_arabic(concat_ws(' ',c.summary,cat.name,(select string_agg(t.name,' ') from public.content_tags ct join public.tags t on t.id=ct.tag_id where ct.content_id=c.id)))),'B') || setweight(to_tsvector('simple',public.normalize_arabic(f.answer)),'C') doc
 from public.content_items c join public.fatwas f on f.content_id=c.id left join public.categories cat on cat.id=c.category_id where c.kind='fatwa' and c.status='Published' and c.deleted_at is null and (c.published_at is null or c.published_at<=now()) and (p_category is null or c.category_id=p_category)),
 ranked as (select d.*, (case when public.normalize_arabic(d.title)=q.q then 10 else 0 end + ts_rank(d.doc,q.exact)*4+ts_rank(d.doc,q.broad))::real rank from docs d cross join queries q where btrim(q.q)='' or d.doc @@ q.exact or d.doc @@ q.broad)
 select r.id,'fatwa'::text,r.title,r.slug,r.summary,r.published_at,r.rank from ranked r order by case when not p_newest then r.rank end desc nulls last,r.published_at desc nulls last,r.id limit greatest(1,least(coalesce(p_size,12),50)) offset greatest(0,least(coalesce(p_offset,0),100000));
$$;
revoke all on function public.fatwa_search(text,uuid,boolean,integer,integer) from public,anon,authenticated;
grant execute on function public.fatwa_search(text,uuid,boolean,integer,integer) to anon,authenticated;
-- Identity uses existing owner-only settings RLS. Only validated image assets can become public.
create or replace function athari_private.validate_identity() returns trigger language plpgsql security definer set search_path='' as $$
declare k text; v text;
begin
 if new.key <> 'site_identity' then return new; end if;
 if not new.is_public or jsonb_typeof(new.value)<>'object' or length(coalesce(new.value->>'name','')) not between 1 and 150 or length(coalesce(new.value->>'description',''))>500 or length(coalesce(new.value->>'maintenance_message',''))>500 then raise exception 'Invalid identity'; end if;
 foreach k in array array['logo_id','hero_id'] loop
  v:=new.value->>k;
  if coalesce(v,'')<>'' and not exists(select 1 from public.media_assets m where m.id::text=v and m.status='Ready' and m.provider in ('supabase','r2') and m.mime_type in ('image/jpeg','image/png','image/webp')) then raise exception 'Invalid identity image'; end if;
 end loop;
 return new;
end $$;
drop trigger if exists validate_site_identity on public.site_settings;
create trigger validate_site_identity before insert or update on public.site_settings for each row execute function athari_private.validate_identity();
revoke all on function athari_private.validate_identity() from public,anon,authenticated;
create or replace function public.archive_asset(asset uuid) returns table(provider text,bucket text,object_path text,mime_type text,size_bytes bigint,duration_seconds numeric,width integer,height integer)
language sql stable security definer set search_path='' as $$
 select m.provider,m.bucket,m.object_path,m.mime_type,m.size_bytes,m.duration_seconds,m.width,m.height from public.media_assets m where m.id=asset and m.status='Ready' and (
 exists(select 1 from public.content_items c where c.status='Published' and c.deleted_at is null and (c.published_at is null or c.published_at<=now()) and (c.cover_id=m.id or exists(select 1 from public.audio_lessons a where a.content_id=c.id and a.asset_id=m.id) or exists(select 1 from public.video_lessons a where a.content_id=c.id and a.asset_id=m.id) or exists(select 1 from public.books a where a.content_id=c.id and a.asset_id=m.id) or exists(select 1 from public.daawa_clips a where a.content_id=c.id and a.asset_id=m.id) or exists(select 1 from public.fatwas a where a.content_id=c.id and a.attachment_id=m.id))) or exists(select 1 from public.scientific_series s where s.status='Published' and s.deleted_at is null and s.cover_id=m.id) or exists(select 1 from public.categories cat where cat.cover_id=m.id and m.mime_type in ('image/jpeg','image/png','image/webp')) or (m.mime_type in ('image/jpeg','image/png','image/webp') and exists(select 1 from public.site_settings s where s.key='site_identity' and s.is_public and m.id::text in (s.value->>'logo_id',s.value->>'hero_id'))));
$$;

revoke all on function public.archive_asset(uuid) from public,anon,authenticated;
grant execute on function public.archive_asset(uuid) to anon,authenticated;

create or replace function athari_private.validate_fatwa_attachment() returns trigger language plpgsql security definer set search_path='' as $$
begin
 if new.attachment_id is not null and not exists(select 1 from public.media_assets m where m.id=new.attachment_id and m.status='Ready' and ((m.provider='youtube' and m.mime_type='video/youtube') or (m.provider in ('supabase','r2') and m.mime_type in ('application/pdf','image/jpeg','image/png','image/webp','audio/mpeg','audio/mp4','audio/wav','audio/x-wav','video/mp4','video/webm')))) then raise exception 'Invalid media'; end if;
 return new;
end $$;
drop trigger if exists validate_fatwa_attachment on public.fatwas;
create trigger validate_fatwa_attachment before insert or update of attachment_id on public.fatwas for each row execute function athari_private.validate_fatwa_attachment();
revoke all on function athari_private.validate_fatwa_attachment() from public,anon,authenticated;
-- Count signed-in interactions only. No raw search text, IP, or visitor fingerprint.
create table if not exists athari_private.engagement_seen(day date not null,user_id uuid not null references auth.users(id) on delete cascade,kind text not null,target text not null,primary key(day,user_id,kind,target));
create table if not exists public.engagement_daily(day date not null,kind text not null,target text not null,total bigint not null default 0,primary key(day,kind,target));
alter table athari_private.engagement_seen enable row level security;
alter table public.engagement_daily enable row level security;
revoke all on athari_private.engagement_seen,public.engagement_daily from public,anon,authenticated;
grant select on public.engagement_daily to authenticated;
drop policy if exists engagement_owner on public.engagement_daily;
create policy engagement_owner on public.engagement_daily for select to authenticated using ((select athari_private.is_owner()));
create or replace function public.record_engagement(p_kind text,p_target text) returns boolean language plpgsql security definer set search_path='' as $$
declare u uuid:=auth.uid(); d date:=(now() at time zone 'UTC')::date; cid uuid; inserted integer;
begin
 if u is null or p_kind is null or p_target is null or p_kind not in ('visit','view','listen','search') then return false; end if;
 if p_kind='visit' then if p_target<>'site' then return false; end if;
 elsif p_kind='search' then if p_target not in ('all','fatwa','audio','video','library','series','clip','transcript') then return false; end if;
 else
  if p_target !~ '^[0-9a-fA-F-]{36}$' then return false; end if;
  begin cid:=p_target::uuid; exception when invalid_text_representation then return false; end;
  if not exists(select 1 from public.content_items c where c.id=cid and c.status='Published' and c.deleted_at is null and (c.published_at is null or c.published_at<=now()) and (p_kind<>'listen' or c.kind='audio')) then return false; end if;
  p_target:=cid::text;
 end if;
 perform pg_advisory_xact_lock(hashtextextended(u::text,81));
 if (select count(*) from athari_private.engagement_seen where day=d and user_id=u)>=100 then return false; end if;
 insert into athari_private.engagement_seen values(d,u,p_kind,p_target) on conflict do nothing;
 get diagnostics inserted=row_count;
 if inserted=0 then return false; end if;
 insert into public.engagement_daily(day,kind,target,total) values(d,p_kind,p_target,1) on conflict(day,kind,target) do update set total=public.engagement_daily.total+1;
 if p_kind='view' then insert into public.content_views(content_id,view_count) values(cid,1) on conflict(content_id) do update set view_count=public.content_views.view_count+1; end if;
 return true;
end $$;
revoke all on function public.record_engagement(text,text) from public,anon,authenticated;
grant execute on function public.record_engagement(text,text) to authenticated;
create or replace function public.prune_engagement() returns void language plpgsql security definer set search_path='' as $$
begin if not athari_private.is_owner() then raise exception 'Access denied'; end if;
 delete from athari_private.engagement_seen where day < (now() at time zone 'UTC')::date-7;
 delete from public.engagement_daily where day < (now() at time zone 'UTC')::date-90;
end $$;
revoke all on function public.prune_engagement() from public,anon,authenticated;
grant execute on function public.prune_engagement() to authenticated;
-- Owner-only aggregate, no direct reader identities. Counts are measured daily distinct actions.
create or replace function public.engagement_report() returns table(kind text,target text,total bigint) language plpgsql stable security definer set search_path='' as $$
begin if not athari_private.is_owner() then raise exception 'Access denied'; end if;
 return query with grouped as (select e.kind k,e.target t,sum(e.total)::bigint n from public.engagement_daily e where e.day >= (now() at time zone 'UTC')::date-29 group by e.kind,e.target), ranked as (select g.*,row_number() over(partition by g.k order by g.n desc,g.t) pos from grouped g) select g.k,'__total__'::text,sum(g.n)::bigint from grouped g group by g.k union all select r.k,r.t,r.n from ranked r where r.pos<=10;
end $$;
revoke all on function public.engagement_report() from public,anon,authenticated;
grant execute on function public.engagement_report() to authenticated;
notify pgrst,'reload schema';
commit;
