-- Stage 3: narrowly restore written benefits and verified identity assets.
create table public.articles(
 content_id uuid primary key,
 kind public.content_kind generated always as ('article'::public.content_kind) stored,
 author text not null,
 body text not null check(length(trim(body)) between 1 and 500000),
 reading_minutes integer check(reading_minutes is null or reading_minutes>0),
 source text not null check(length(trim(source))>0),
 reference text,
 issued_on date,
 foreign key(content_id,kind) references public.content_items(id,kind) on delete restrict
);
alter table public.articles enable row level security;
revoke all on public.articles from public,anon,authenticated;
grant select on public.articles to anon,authenticated;
grant insert,update,delete on public.articles to authenticated;
create policy read_detail on public.articles for select to anon,authenticated using(athari_private.read_content(content_id));
create policy write_detail on public.articles for all to authenticated using(athari_private.edit_content(content_id)) with check(athari_private.edit_content(content_id));
create trigger guard_detail before insert or update or delete on public.articles for each row execute function athari_private.guard_detail();
create trigger audit_change after insert or update or delete on public.articles for each row execute function athari_private.audit_change();
insert into public.admin_permissions(permission_key,label,group_name) values('content.manage.article','إدارة الفوائد المكتوبة','المحتوى') on conflict do nothing;
CREATE OR REPLACE FUNCTION public.admin_save_content(p_id uuid, p_kind content_kind, p_data jsonb, p_detail jsonb, p_publish boolean, p_tags uuid[])
 RETURNS uuid
 LANGUAGE plpgsql
 SET search_path TO ''
AS $function$
declare cid uuid; a uuid; old_status public.content_status;
begin
 if not athari_private.is_admin() or not athari_private.can_manage_content(p_kind) then raise exception 'Access denied'; end if;
 if p_publish and not athari_private.admin_has_permission('content.publish') then raise exception 'Publish permission required'; end if;
 if p_id is null then
  if not athari_private.admin_has_permission('content.create') then raise exception 'Create permission required'; end if;
  insert into public.content_items(kind,title,slug,summary,description,speaker,category_id,cover_id,allow_download) values(p_kind,p_data->>'title',p_data->>'slug',coalesce(p_data->>'summary',''),coalesce(p_data->>'description',''),p_data->>'speaker',nullif(p_data->>'category_id','')::uuid,nullif(p_data->>'cover_id','')::uuid,coalesce((p_data->>'allow_download')::boolean,false)) returning id into cid;
 else
  select status into old_status from public.content_items where id=p_id and kind=p_kind and deleted_at is null and athari_private.can_edit(created_by) and athari_private.can_manage_content(kind) for update;
  if not found then raise exception 'Access denied'; end if;
  update public.content_items set status='Draft',title=p_data->>'title',slug=p_data->>'slug',summary=coalesce(p_data->>'summary',''),description=coalesce(p_data->>'description',''),speaker=p_data->>'speaker',category_id=nullif(p_data->>'category_id','')::uuid,cover_id=nullif(p_data->>'cover_id','')::uuid,allow_download=coalesce((p_data->>'allow_download')::boolean,false) where id=p_id returning id into cid;
 end if;
 a:=nullif(p_detail->>'asset_id','')::uuid;
 if a is null and p_id is not null and (case p_kind
  when 'audio' then exists(select 1 from public.audio_lessons where content_id=cid)
  when 'video' then exists(select 1 from public.video_lessons where content_id=cid)
  when 'clip' then exists(select 1 from public.daawa_clips where content_id=cid)
  when 'book' then exists(select 1 from public.books where content_id=cid)
  else false end) then raise exception 'Select the existing file or a replacement'; end if;
 if a is not null and not exists(select 1 from public.media_assets where id=a and status='Ready' and (case p_kind when 'audio' then mime_type like 'audio/%' when 'video' then mime_type like 'video/%' when 'clip' then mime_type like 'video/%' when 'book' then mime_type='application/pdf' else false end)) then raise exception 'Invalid media'; end if;
 case p_kind
  when 'audio' then if a is not null then insert into public.audio_lessons(content_id,asset_id,recorded_on) values(cid,a,nullif(p_detail->>'recorded_on','')::date) on conflict(content_id) do update set asset_id=excluded.asset_id,recorded_on=excluded.recorded_on; end if;
  when 'video' then if a is not null then insert into public.video_lessons(content_id,asset_id,recorded_on,quality) values(cid,a,nullif(p_detail->>'recorded_on','')::date,p_detail->>'quality') on conflict(content_id) do update set asset_id=excluded.asset_id,recorded_on=excluded.recorded_on,quality=excluded.quality; end if;
  when 'clip' then if a is not null then insert into public.daawa_clips(content_id,asset_id) values(cid,a) on conflict(content_id) do update set asset_id=excluded.asset_id; end if;
  when 'book' then if a is not null then insert into public.books(content_id,asset_id,author,editor,publisher,page_count,issued_on) values(cid,a,p_detail->>'author',p_detail->>'editor',p_detail->>'publisher',nullif(p_detail->>'page_count','')::int,nullif(p_detail->>'issued_on','')::date) on conflict(content_id) do update set asset_id=excluded.asset_id,author=excluded.author,editor=excluded.editor,publisher=excluded.publisher,page_count=excluded.page_count,issued_on=excluded.issued_on; end if;
  when 'transcript' then insert into public.transcripts(content_id,body,related_content_id) values(cid,p_detail->>'body',nullif(p_detail->>'related_content_id','')::uuid) on conflict(content_id) do update set body=excluded.body,related_content_id=excluded.related_content_id;
  when 'article' then insert into public.articles(content_id,author,body,reading_minutes,source,reference,issued_on) values(cid,coalesce(nullif(p_detail->>'author',''),p_data->>'speaker'),p_detail->>'body',nullif(p_detail->>'reading_minutes','')::int,coalesce(p_detail->>'source',''),p_detail->>'reference',nullif(p_detail->>'issued_on','')::date) on conflict(content_id) do update set author=excluded.author,body=excluded.body,reading_minutes=excluded.reading_minutes,source=excluded.source,reference=excluded.reference,issued_on=excluded.issued_on;
  when 'fatwa' then insert into public.fatwas(content_id,question,answer,source,reference,issued_on,attachment_id) values(cid,p_detail->>'question',p_detail->>'answer',p_detail->>'source',p_detail->>'reference',nullif(p_detail->>'issued_on','')::date,nullif(p_detail->>'attachment_id','')::uuid) on conflict(content_id) do update set question=excluded.question,answer=excluded.answer,source=excluded.source,reference=excluded.reference,issued_on=excluded.issued_on,attachment_id=excluded.attachment_id;
 end case;
 delete from public.content_tags where content_id=cid and not(tag_id=any(coalesce(p_tags,'{}'::uuid[])));
 insert into public.content_tags(content_id,tag_id) select cid,x from unnest(coalesce(p_tags,'{}'::uuid[])) x on conflict do nothing;
 if p_publish then update public.content_items set status='Published' where id=cid; end if;
 return cid;
end $function$;
CREATE OR REPLACE FUNCTION athari_private.guard_publish()
 RETURNS trigger
 LANGUAGE plpgsql
 SET search_path TO ''
AS $function$
declare ok boolean; aid uuid;
begin
 if tg_op='UPDATE' and new.kind<>old.kind then raise exception 'Immutable content kind'; end if;
 if new.status='Published' and (tg_op='INSERT' or old.status is distinct from new.status)
    and not athari_private.admin_has_permission('content.publish') then raise exception 'Publish permission required'; end if;
 if new.status='Published' then
  if new.deleted_at is not null then raise exception 'Archive before deleting'; end if;
  case new.kind
   when 'audio' then select asset_id into aid from public.audio_lessons where content_id=new.id; ok:=found;
   when 'video' then select asset_id into aid from public.video_lessons where content_id=new.id; ok:=found;
   when 'book' then select asset_id into aid from public.books where content_id=new.id; ok:=found;
   when 'clip' then select asset_id into aid from public.daawa_clips where content_id=new.id; ok:=found;
   when 'transcript' then select exists(select 1 from public.transcripts where content_id=new.id) into ok;
   when 'article' then select exists(select 1 from public.articles where content_id=new.id and length(trim(body))>0 and length(trim(source))>0) into ok;
   when 'fatwa' then select attachment_id into aid from public.fatwas where content_id=new.id; ok:=found;
  end case;
  if not coalesce(ok,false) then raise exception 'Content details required'; end if;
  if aid is not null and not exists(select 1 from public.media_assets where id=aid and status='Ready') then raise exception 'Media not ready'; end if;
  if new.cover_id is not null and not exists(select 1 from public.media_assets where id=new.cover_id and status='Ready') then raise exception 'Cover not ready'; end if;
  if tg_op='INSERT' then new.published_at=now(); elsif old.status<>'Published' then new.published_at=now(); else new.published_at=old.published_at; end if;
 else new.published_at=null; end if;
 return new;
end $function$;
CREATE OR REPLACE FUNCTION public.archive_asset(asset uuid)
 RETURNS TABLE(provider text, bucket text, object_path text, mime_type text, size_bytes bigint, duration_seconds numeric, width integer, height integer)
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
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
    or exists(select 1 from public.site_settings s where s.is_public and m.mime_type in ('image/jpeg','image/png','image/webp') and ((s.key='scholar_profile' and m.id::text=s.value->>'portrait_id') or (s.key='site_identity' and m.id::text in (s.value->>'logo_id',s.value->>'hero_id'))))
    or exists(select 1 from public.categories cat where cat.cover_id=m.id and m.mime_type in ('image/jpeg','image/png','image/webp'))
  );
$function$;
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
