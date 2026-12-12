begin;
-- Invoker rights: retain all existing RLS and explicitly exclude unpublished records.
create or replace function public.archive_search(q text, section text default null, category uuid default null, newest boolean default true, page_offset integer default 0, page_size integer default 12)
returns table(id uuid, kind text, title text, slug text, summary text, published_at timestamptz, score real)
language sql stable security invoker set search_path='' as $$
 with query as (select plainto_tsquery('simple',public.normalize_arabic(left(coalesce(q,''),200))) as ts),
 entries as (
 select c.id,c.kind::text kind,c.title,c.slug,c.summary,c.published_at,c.category_id,
 setweight(to_tsvector('simple',public.normalize_arabic(c.title)),'A') ||
 to_tsvector('simple',public.normalize_arabic(concat_ws(' ',c.summary,c.description,cat.name,t.body,f.question,f.answer,
 (select string_agg(g.name,' ') from public.content_tags ct join public.tags g on g.id=ct.tag_id where ct.content_id=c.id),
 (select string_agg(s.title,' ') from public.episode_content ec join public.series_episodes e on e.id=ec.episode_id join public.scientific_series s on s.id=e.series_id where ec.content_id=c.id and s.status='Published' and s.deleted_at is null)))) doc
 from public.content_items c left join public.categories cat on cat.id=c.category_id left join public.transcripts t on t.content_id=c.id left join public.fatwas f on f.content_id=c.id
 where c.status='Published' and c.deleted_at is null and (c.published_at is null or c.published_at<=now())
 union all
 select s.id,'series',s.title,s.slug,s.description,s.created_at,s.category_id,to_tsvector('simple',public.normalize_arabic(concat_ws(' ',s.title,s.description,cat.name))) from public.scientific_series s left join public.categories cat on cat.id=s.category_id where s.status='Published' and s.deleted_at is null
 ) select e.id,e.kind,e.title,e.slug,e.summary,e.published_at,ts_rank(e.doc,query.ts) from entries e cross join query
 where (section is null or e.kind=section or (section='library' and e.kind in ('book','transcript'))) and (category is null or e.category_id=category) and (trim(coalesce(q,''))='' or e.doc @@ query.ts)
 order by case when not newest then ts_rank(e.doc,query.ts) end desc nulls last,e.published_at desc nulls last,e.id
 limit greatest(1,least(coalesce(page_size,12),50)) offset greatest(0,least(coalesce(page_offset,0),100000));
$$;
revoke all on function public.archive_search(text,text,uuid,boolean,integer,integer) from public;
grant execute on function public.archive_search(text,text,uuid,boolean,integer,integer) to anon,authenticated;
-- Expose only Ready assets linked to currently published material. No storage privileges are granted here.
create or replace function public.archive_asset(asset uuid) returns table(provider text,bucket text,object_path text,mime_type text,size_bytes bigint,duration_seconds numeric,width integer,height integer)
language sql stable security definer set search_path='' as $$
 select m.provider,m.bucket,m.object_path,m.mime_type,m.size_bytes,m.duration_seconds,m.width,m.height from public.media_assets m where m.id=asset and m.status='Ready' and (
 exists(select 1 from public.content_items c where c.status='Published' and c.deleted_at is null and (c.published_at is null or c.published_at<=now()) and (c.cover_id=m.id or exists(select 1 from public.audio_lessons a where a.content_id=c.id and a.asset_id=m.id) or exists(select 1 from public.video_lessons a where a.content_id=c.id and a.asset_id=m.id) or exists(select 1 from public.books a where a.content_id=c.id and a.asset_id=m.id) or exists(select 1 from public.daawa_clips a where a.content_id=c.id and a.asset_id=m.id) or exists(select 1 from public.fatwas a where a.content_id=c.id and a.attachment_id=m.id))) or exists(select 1 from public.scientific_series s where s.status='Published' and s.deleted_at is null and s.cover_id=m.id));
$$;
revoke all on function public.archive_asset(uuid) from public;
grant execute on function public.archive_asset(uuid) to anon,authenticated;
commit;
