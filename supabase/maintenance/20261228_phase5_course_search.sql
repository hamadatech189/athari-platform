-- Scoped names for education management, limited to actual applicants/enrollees.
create function public.course_member_names(p_users uuid[]) returns table(id uuid,display_name text)
language sql stable security definer set search_path='' as $$
select p.id,p.display_name from public.profiles p
where cardinality(p_users)<=250 and p.id=any(p_users)
and (athari_private.course_staff('courses.enrollments') or athari_private.course_staff('courses.students') or athari_private.course_staff('courses.reports'))
and (exists(select 1 from public.course_enrollment_requests r where r.user_id=p.id) or exists(select 1 from public.course_enrollments e where e.user_id=p.id))
$$;
revoke all on function public.course_member_names(uuid[]) from public,anon,authenticated;
grant execute on function public.course_member_names(uuid[]) to authenticated;
CREATE OR REPLACE FUNCTION public.archive_search(q text, section text DEFAULT NULL::text, category uuid DEFAULT NULL::uuid, newest boolean DEFAULT true, page_offset integer DEFAULT 0, page_size integer DEFAULT 12)
 RETURNS TABLE(id uuid, kind text, title text, slug text, summary text, published_at timestamp with time zone, score real)
 LANGUAGE sql
 STABLE
 SET search_path TO ''
AS $function$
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
        c.summary,c.description,t.body,f.question,f.answer,b.searchable_text,ar.body,ar.author,ar.source,ar.reference,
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
    left join public.articles ar on ar.content_id=c.id
    where c.status='Published' and c.deleted_at is null
      and (c.published_at is null or c.published_at<=now())
    union all
    select s.id,'series',s.title,s.slug,s.description,s.created_at,s.category_id,0::integer,
      setweight(to_tsvector('simple',public.normalize_arabic(s.title)),'A')
      || setweight(to_tsvector('simple',public.normalize_arabic(cat.name||' '||s.description)),'B')
    from public.scientific_series s
    left join public.categories cat on cat.id=s.category_id
    where s.status='Published' and s.deleted_at is null
    union all
    select c.id,'course',c.title,c.slug,c.summary,c.created_at,c.category_id,0::integer,
      setweight(to_tsvector('simple',public.normalize_arabic(c.title)),'A')
      || setweight(to_tsvector('simple',public.normalize_arabic(concat_ws(' ',c.subtitle,c.instructor,cat.name,array_to_string(c.keywords,' ')))),'B')
      || setweight(to_tsvector('simple',public.normalize_arabic(concat_ws(' ',c.summary,c.description,c.objectives,c.requirements))),'C')
    from public.courses c left join public.categories cat on cat.id=c.category_id
    where c.status<>'draft'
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
  where (section is null or r.kind=section or (section='library' and r.kind in ('book','transcript')))
    and (category is null or r.category_id=category)
  order by case when not newest then r.relevance end desc nulls last,
    case when section='book' then r.display_order end asc nulls last,
    r.published_at desc nulls last,r.id
  limit greatest(1,least(coalesce(page_size,12),50))
  offset greatest(0,least(coalesce(page_offset,0),100000));
$function$;
