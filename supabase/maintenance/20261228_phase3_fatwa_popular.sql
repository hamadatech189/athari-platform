CREATE OR REPLACE FUNCTION public.fatwa_popular_search(p_q text, p_category uuid DEFAULT NULL::uuid, p_offset integer DEFAULT 0, p_size integer DEFAULT 12)
 RETURNS TABLE(id uuid, kind text, title text, slug text, summary text, published_at timestamp with time zone, score real)
 LANGUAGE sql
 STABLE
 SET search_path TO ''
AS $function$
 with input as (select public.normalize_arabic(left(coalesce(p_q,''),200)) q),
 tokens as (select distinct lexeme from input cross join lateral unnest(tsvector_to_array(to_tsvector('simple',q))) lexeme where length(lexeme)>1 and lexeme not in ('ما','هل','حكم','كيف','ماذا','عن','في','من','على','علي','هو','هي','هذا','هذه','ذلك','الشيخ','سؤال','فتوي','الفتوي','فتوى','الفتوى')),
 queries as (select q,plainto_tsquery('simple',q) exact,coalesce((select to_tsquery('simple',string_agg(quote_literal(lexeme),' | ')) from tokens),plainto_tsquery('simple','')) broad from input),
 docs as (select c.id,c.slug,c.published_at,c.category_id,f.question title,coalesce(nullif(c.summary,''),left(f.answer,220)) summary,
 setweight(to_tsvector('simple',public.normalize_arabic(f.question||' '||c.title)),'A') || setweight(to_tsvector('simple',public.normalize_arabic(concat_ws(' ',c.summary,cat.name,(select string_agg(t.name,' ') from public.content_tags ct join public.tags t on t.id=ct.tag_id where ct.content_id=c.id)))),'B') || setweight(to_tsvector('simple',public.normalize_arabic(f.answer)),'C') doc
 from public.content_items c join public.fatwas f on f.content_id=c.id left join public.categories cat on cat.id=c.category_id where c.kind='fatwa' and c.status='Published' and c.deleted_at is null and (c.published_at is null or c.published_at<=now()) and (p_category is null or c.category_id=p_category)),
 ranked as (select d.*, (case when public.normalize_arabic(d.title)=q.q then 10 else 0 end + ts_rank(d.doc,q.exact)*4+ts_rank(d.doc,q.broad))::real rank from docs d cross join queries q where btrim(q.q)='' or d.doc @@ q.exact or d.doc @@ q.broad)
 select r.id,'fatwa'::text,r.title,r.slug,r.summary,r.published_at,r.rank from ranked r left join public.content_views v on v.content_id=r.id order by coalesce(v.view_count,0) desc,r.rank desc nulls last,r.published_at desc nulls last,r.id limit greatest(1,least(coalesce(p_size,12),50)) offset greatest(0,least(coalesce(p_offset,0),100000));
$function$;
revoke all on function public.fatwa_popular_search(text,uuid,integer,integer) from public;
grant execute on function public.fatwa_popular_search(text,uuid,integer,integer) to anon,authenticated;
