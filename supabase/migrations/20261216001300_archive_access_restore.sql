-- Stage 2: restore capabilities that later definitions accidentally removed.
begin;

-- Branding artwork is public only if explicitly selected by the owner.
-- Other assets require a completed signed-in member and published references.
create or replace function public.archive_asset(asset uuid)
returns table(provider text,bucket text,object_path text,mime_type text,size_bytes bigint,duration_seconds numeric,width integer,height integer)
language sql stable security definer set search_path='' as $$
 select m.provider,m.bucket,m.object_path,m.mime_type,m.size_bytes,m.duration_seconds,m.width,m.height
 from public.media_assets m
 where m.id=asset and m.status='Ready' and (
  (m.provider in ('supabase','r2') and m.mime_type in ('image/jpeg','image/png','image/webp') and exists(
   select 1 from public.site_settings s where s.is_public and
    ((s.key='site_identity' and m.id::text in (s.value->>'logo_id',s.value->>'hero_id'))
    or (s.key='scholar_profile' and m.id::text=s.value->>'portrait_id'))))
  or (athari_private.member_archive_access() and (
   exists(select 1 from public.content_items c where c.status='Published' and c.deleted_at is null
    and (c.published_at is null or c.published_at<=now())
    and (c.cover_id=m.id or exists(select 1 from public.audio_lessons a where a.content_id=c.id and a.asset_id=m.id)
     or exists(select 1 from public.video_lessons v where v.content_id=c.id and v.asset_id=m.id)
     or exists(select 1 from public.books b where b.content_id=c.id and b.asset_id=m.id)
     or exists(select 1 from public.daawa_clips d where d.content_id=c.id and d.asset_id=m.id)
     or exists(select 1 from public.fatwas f where f.content_id=c.id and f.attachment_id=m.id)
     or exists(select 1 from public.transcripts t where t.content_id=c.id and (t.pdf_asset_id=m.id or t.audio_asset_id=m.id))))
   or exists(select 1 from public.scientific_series s where s.status='Published' and s.deleted_at is null and s.cover_id=m.id)
   or exists(select 1 from public.categories cat where cat.cover_id=m.id and m.mime_type in ('image/jpeg','image/png','image/webp'))
   or exists(select 1 from public.course_lessons l join public.course_sections s on s.id=l.section_id
    join public.courses c on c.id=s.course_id where l.asset_id=m.id and c.status='Published' and c.deleted_at is null
    and (c.access_level='account' or l.is_preview or exists(select 1 from public.course_enrollments e
     where e.course_id=c.id and e.user_id=auth.uid() and e.status='active')))
  ))
 )
$$;
revoke all on function public.archive_asset(uuid) from public,anon,authenticated;
grant execute on function public.archive_asset(uuid) to anon,authenticated;

-- Validate portraits at the database boundary, in addition to the admin editor.
create or replace function athari_private.validate_scholar_profile() returns trigger
language plpgsql security definer set search_path='' as $$
declare portrait text;
begin
 if new.key<>'scholar_profile' then return new; end if;
 if not new.is_public or jsonb_typeof(new.value)<>'object'
  or length(btrim(coalesce(new.value->>'name',''))) not between 2 and 150
  or length(coalesce(new.value->>'title',''))>150
  or length(coalesce(new.value->>'short_bio',''))>600
  or length(coalesce(new.value->>'biography',''))>12000 then raise exception 'Invalid scholar profile'; end if;
 portrait:=new.value->>'portrait_id';
 if coalesce(portrait,'')<>'' and not exists(
  select 1 from public.media_assets m where m.id::text=portrait and m.status='Ready'
   and m.provider in ('supabase','r2') and m.mime_type in ('image/jpeg','image/png','image/webp')
 ) then raise exception 'Invalid scholar portrait'; end if;
 return new;
end $$;
revoke all on function athari_private.validate_scholar_profile() from public,anon,authenticated;
create trigger validate_scholar_profile before insert or update on public.site_settings
for each row execute function athari_private.validate_scholar_profile();

create or replace function public.archive_search(
  q text,
  section text default null,
  category uuid default null,
  newest boolean default true,
  page_offset integer default 0,
  page_size integer default 12
) returns table(id uuid,kind text,title text,slug text,summary text,published_at timestamptz,score real)
language sql stable security invoker set search_path='' as $$
  with input as (
    select public.normalize_arabic(left(coalesce(q,''),200)) normalized
  ), tokens as (
    select distinct lexeme from input
    cross join lateral unnest(tsvector_to_array(to_tsvector('simple',normalized))) lexeme
    where length(lexeme)>1 and lexeme not in ('ما','هل','حكم','كيف','ماذا','عن','في','من','على','علي','هو','هي','هذا','هذه','ذلك','الشيخ','سؤال','فتوي','الفتوي','فتوى','الفتوى')
  ), queries as (
    select normalized,
      plainto_tsquery('simple',normalized) exact_query,
      coalesce((select to_tsquery('simple',string_agg(quote_literal(lexeme),' | ')) from tokens),
        plainto_tsquery('simple','')) broad_query
    from input
  ), entries as (
    select c.id,c.kind::text kind,c.title,c.slug,c.summary,c.published_at,c.category_id,
      coalesce(b.display_order,0) display_order,
      setweight(to_tsvector('simple',public.normalize_arabic(c.title)),'A')
      || setweight(to_tsvector('simple',public.normalize_arabic(concat_ws(' ',
        cat.name,b.author,b.editor,b.publisher,b.source
      ))),'B')
      || setweight(to_tsvector('simple',public.normalize_arabic(concat_ws(' ',
        c.summary,c.description,t.body,f.question,f.answer,b.searchable_text,
        (select string_agg(g.name,' ') from public.content_tags ct join public.tags g on g.id=ct.tag_id where ct.content_id=c.id),
        (select string_agg(s.title,' ') from public.episode_content ec
          join public.series_episodes e on e.id=ec.episode_id
          join public.scientific_series s on s.id=e.series_id
          where ec.content_id=c.id and s.status='Published' and s.deleted_at is null)
      ))),'C') doc
    from public.content_items c
    left join public.categories cat on cat.id=c.category_id
    left join public.transcripts t on t.content_id=c.id
    left join public.fatwas f on f.content_id=c.id
    left join public.books b on b.content_id=c.id
    where c.status='Published' and c.deleted_at is null
      and (c.published_at is null or c.published_at<=now())
    union all
    select s.id,'series',s.title,s.slug,s.description,s.created_at,s.category_id,0::integer,
      setweight(to_tsvector('simple',public.normalize_arabic(s.title)),'A')
      || setweight(to_tsvector('simple',public.normalize_arabic(cat.name||' '||s.description)),'B')
    from public.scientific_series s
    left join public.categories cat on cat.id=s.category_id
    where s.status='Published' and s.deleted_at is null
  ), ranked as (
    select e.*,(
      case when public.normalize_arabic(e.title)=queries.normalized then 10 else 0 end
      + ts_rank(e.doc,queries.exact_query)*4
      + ts_rank(e.doc,queries.broad_query)
    )::real relevance
    from entries e cross join queries
    where trim(coalesce(queries.normalized,''))=''
      or e.doc @@ queries.exact_query or e.doc @@ queries.broad_query
  )
  select r.id,r.kind,r.title,r.slug,r.summary,r.published_at,r.relevance
  from ranked r cross join queries
  where athari_private.member_archive_access()
    and (section is null or r.kind=section or (section='library' and r.kind in ('book','transcript')))
    and (category is null or r.category_id=category)
  order by case when not newest then r.relevance end desc nulls last,
    case when section='book' then r.display_order end asc nulls last,
    r.published_at desc nulls last,r.id
  limit greatest(1,least(coalesce(page_size,12),50))
  offset greatest(0,least(coalesce(page_offset,0),100000));
$$;
revoke all on function public.archive_search(text,text,uuid,boolean,integer,integer) from public,anon;
grant execute on function public.archive_search(text,text,uuid,boolean,integer,integer) to authenticated;


-- These invoker RPCs read private archive tables, so anonymous execution is
-- unnecessary. Storage and individual public branding artwork still work.
revoke execute on function public.archive_detail_lookup(text,text) from anon;
revoke execute on function public.fatwa_search(text,uuid,boolean,integer,integer) from anon;
revoke execute on function public.archive_card_art(uuid[],uuid[],uuid[]) from anon;

notify pgrst,'reload schema';
commit;
