begin;

-- Book metadata: additive columns only; existing books and identifiers are preserved.
alter table public.books
  add column if not exists source text not null default '',
  add column if not exists rights_note text not null default '',
  add column if not exists searchable_text text not null default '',
  add column if not exists display_order integer not null default 0;

-- Transcript extensions. The original body and related_content_id remain unchanged.
alter table public.transcripts
  add column if not exists pdf_asset_id uuid references public.media_assets(id) on delete restrict,
  add column if not exists audio_asset_id uuid references public.media_assets(id) on delete restrict,
  add column if not exists related_series_id uuid references public.scientific_series(id) on delete restrict,
  add column if not exists related_episode_id uuid references public.series_episodes(id) on delete restrict,
  add column if not exists timed_segments jsonb not null default '[]'::jsonb;

do $$ begin
  if not exists (
    select 1 from pg_constraint
    where conname='transcripts_timed_segments_array'
      and conrelid='public.transcripts'::regclass
  ) then
    alter table public.transcripts add constraint transcripts_timed_segments_array
      check (jsonb_typeof(timed_segments)='array');
  end if;
end $$;

create index if not exists books_display_order_idx
  on public.books(display_order, content_id);
create index if not exists transcripts_related_series_idx
  on public.transcripts(related_series_id) where related_series_id is not null;
create index if not exists transcripts_related_episode_idx
  on public.transcripts(related_episode_id) where related_episode_id is not null;

-- Seed the five requested top-level book categories without replacing existing taxonomy.
insert into public.categories(name,slug,parent_id) values
 ('كتب التوحيد والعقيدة','books-tawhid-aqidah',null),
 ('كتب الفقه وأصوله','books-fiqh-usul',null),
 ('كتب الحديث وعلومه','books-hadith-uloom',null),
 ('كتب التزكية والسلوك','books-tazkiyah-suluk',null),
 ('كتب الفرق والملل والنحل','books-firaq-milal-nihal',null)
on conflict (slug) do nothing;

-- Prevent category loops while retaining arbitrary future subcategory depth.
create or replace function athari_private.prevent_category_cycle()
returns trigger language plpgsql security definer set search_path='' as $$
begin
  if new.parent_id is null then return new; end if;
  if new.parent_id=new.id then raise exception 'Category cannot be its own parent'; end if;
  if exists (
    with recursive ancestors(id,parent_id,depth) as (
      select c.id,c.parent_id,1 from public.categories c where c.id=new.parent_id
      union all
      select p.id,p.parent_id,a.depth+1
      from public.categories p join ancestors a on p.id=a.parent_id
      where a.depth<100
    )
    select 1 from ancestors where id=new.id
  ) then raise exception 'Category hierarchy cycle'; end if;
  return new;
end $$;
drop trigger if exists prevent_category_cycle on public.categories;
create trigger prevent_category_cycle before insert or update of parent_id on public.categories
for each row execute function athari_private.prevent_category_cycle();
revoke all on function athari_private.prevent_category_cycle() from public,anon,authenticated;

-- Enforce transcript attachment and series/episode invariants even for direct
-- PostgREST updates, not only when the admin form calls its RPC.
create or replace function athari_private.validate_transcript_extras()
returns trigger language plpgsql security definer set search_path='' as $$
declare episode_series uuid;
begin
  if jsonb_typeof(new.timed_segments)<>'array' or jsonb_array_length(new.timed_segments)>5000 then
    raise exception 'Invalid transcript segments';
  end if;
  if exists(
    select 1 from jsonb_array_elements(new.timed_segments) as items(segment)
    where jsonb_typeof(segment)<>'object'
      or length(trim(coalesce(segment->>'text','')))=0
      or length(segment->>'text')>10000
      or case when coalesce(segment->>'start_seconds','') ~ '^([0-9]+)(\.[0-9]+)?$'
        then (segment->>'start_seconds')::numeric<0 else true end
  ) then raise exception 'Invalid transcript segment'; end if;
  if new.pdf_asset_id is not null and not exists(
    select 1 from public.media_assets where id=new.pdf_asset_id and status='Ready' and mime_type='application/pdf'
  ) then raise exception 'Invalid transcript PDF'; end if;
  if new.audio_asset_id is not null and not exists(
    select 1 from public.media_assets where id=new.audio_asset_id and status='Ready' and mime_type like 'audio/%'
  ) then raise exception 'Invalid transcript audio'; end if;
  if new.related_episode_id is not null then
    select series_id into episode_series from public.series_episodes where id=new.related_episode_id;
    if not found then raise exception 'Invalid related episode'; end if;
    if new.related_series_id is not null and new.related_series_id<>episode_series then
      raise exception 'Episode does not belong to selected series';
    end if;
    new.related_series_id:=coalesce(new.related_series_id,episode_series);
  end if;
  if new.related_series_id is not null and not exists(
    select 1 from public.scientific_series s where s.id=new.related_series_id and s.deleted_at is null
      and (s.status='Published' or athari_private.can_manage_series(s.created_by))
  ) then raise exception 'Invalid related series'; end if;
  return new;
end $$;
drop trigger if exists validate_transcript_extras on public.transcripts;
create trigger validate_transcript_extras before insert or update on public.transcripts
  for each row execute function athari_private.validate_transcript_extras();
revoke all on function athari_private.validate_transcript_extras() from public,anon,authenticated;

-- Related materials for a book. The source is always a book; the target can be
-- any readable content item. No content row is copied or deleted by this table.
create table if not exists public.content_relations (
  content_id uuid not null references public.content_items(id) on delete restrict,
  related_content_id uuid not null references public.content_items(id) on delete restrict,
  display_order integer not null default 0,
  created_at timestamptz not null default now(),
  primary key(content_id,related_content_id),
  check(content_id<>related_content_id)
);
alter table public.content_relations enable row level security;
revoke all on public.content_relations from public,anon,authenticated;
grant select on public.content_relations to anon,authenticated;
grant insert,delete on public.content_relations to authenticated;
drop policy if exists read_relations on public.content_relations;
create policy read_relations on public.content_relations for select to anon,authenticated
  using (athari_private.read_content(content_id) and athari_private.read_content(related_content_id));
drop policy if exists write_relations on public.content_relations;
create policy write_relations on public.content_relations for all to authenticated
  using (athari_private.edit_content(content_id))
  with check (athari_private.edit_content(content_id) and athari_private.read_content(related_content_id));
drop trigger if exists audit_change on public.content_relations;
create trigger audit_change after insert or update or delete on public.content_relations
  for each row execute function athari_private.audit_change();

create or replace function athari_private.guard_content_relation()
returns trigger language plpgsql security definer set search_path='' as $$
begin
  if not exists(select 1 from public.content_items where id=new.content_id and kind='book' and deleted_at is null) then
    raise exception 'Related-material source must be a book';
  end if;
  if not exists(select 1 from public.content_items where id=new.related_content_id and deleted_at is null) then
    raise exception 'Related material is unavailable';
  end if;
  return new;
end $$;
drop trigger if exists guard_content_relation on public.content_relations;
create trigger guard_content_relation before insert or update on public.content_relations
  for each row execute function athari_private.guard_content_relation();
revoke all on function athari_private.guard_content_relation() from public,anon,authenticated;

-- Per-account reading position. Anonymous readers use local browser storage;
-- authenticated readers can sync progress between their own devices.
create table if not exists public.reading_progress (
  user_id uuid not null references public.profiles(id) on delete cascade,
  content_id uuid not null references public.content_items(id) on delete restrict,
  page_number integer not null check(page_number>0),
  updated_at timestamptz not null default now(),
  primary key(user_id,content_id)
);
alter table public.reading_progress enable row level security;
revoke all on public.reading_progress from public,anon,authenticated;
grant select,insert,update on public.reading_progress to authenticated;
drop policy if exists own_book_reading_progress on public.reading_progress;
create policy own_book_reading_progress on public.reading_progress for all to authenticated
  using (
    user_id=auth.uid()
    and athari_private.read_content(content_id)
    and exists(select 1 from public.content_items c where c.id=content_id and c.kind='book')
  )
  with check (
    user_id=auth.uid()
    and athari_private.read_content(content_id)
    and exists(select 1 from public.content_items c where c.id=content_id and c.kind='book')
  );

-- Owner/editor-only metadata and related-book save; permissions are checked at DB boundary.
create or replace function public.admin_save_book_metadata(
  p_content_id uuid,
  p_source text,
  p_rights_note text,
  p_searchable_text text,
  p_display_order integer,
  p_related_ids uuid[]
) returns void language plpgsql security invoker set search_path='' as $$
declare ids uuid[]:=coalesce(p_related_ids,'{}'::uuid[]);
begin
  if not athari_private.is_admin()
     or not athari_private.admin_has_permission('content.manage.book')
     or not athari_private.edit_content(p_content_id)
     or not exists(select 1 from public.content_items where id=p_content_id and kind='book') then
    raise exception 'Access denied';
  end if;
  if coalesce(array_length(ids,1),0)>30 then raise exception 'Too many related materials'; end if;
  if (select count(distinct related_id) from unnest(ids) as selected(related_id))<>coalesce(array_length(ids,1),0) then
    raise exception 'Duplicate related material';
  end if;
  if exists(
    select 1 from unnest(ids) as selected(related_id)
    where related_id=p_content_id or not exists(
      select 1 from public.content_items c
      where c.id=related_id and c.deleted_at is null and athari_private.read_content(c.id)
    )
  ) then raise exception 'Invalid related material'; end if;
  update public.books set
    source=left(coalesce(p_source,''),1000),
    rights_note=left(coalesce(p_rights_note,''),2000),
    searchable_text=left(coalesce(p_searchable_text,''),2000000),
    display_order=coalesce(p_display_order,0)
  where content_id=p_content_id;
  if not found then raise exception 'Book details not found'; end if;
  delete from public.content_relations where content_id=p_content_id;
  insert into public.content_relations(content_id,related_content_id,display_order)
    select p_content_id,x,ordinality::integer
    from unnest(ids) with ordinality as selected(x,ordinality);
end $$;
revoke all on function public.admin_save_book_metadata(uuid,text,text,text,integer,uuid[]) from public,anon;
grant execute on function public.admin_save_book_metadata(uuid,text,text,text,integer,uuid[]) to authenticated;

-- Transcript extras are optional. Validate file type/readiness and timestamp payloads.
create or replace function public.admin_save_transcript_extras(
  p_content_id uuid,
  p_pdf_asset_id uuid,
  p_audio_asset_id uuid,
  p_related_series_id uuid,
  p_related_episode_id uuid,
  p_timed_segments jsonb
) returns void language plpgsql security invoker set search_path='' as $$
declare v_segments jsonb:=coalesce(p_timed_segments,'[]'::jsonb); v_series uuid;
begin
  if not athari_private.is_admin()
     or not athari_private.admin_has_permission('content.manage.transcript')
     or not athari_private.edit_content(p_content_id)
     or not exists(select 1 from public.content_items where id=p_content_id and kind='transcript') then
    raise exception 'Access denied';
  end if;
  if jsonb_typeof(v_segments)<>'array' or jsonb_array_length(v_segments)>5000 then
    raise exception 'Invalid transcript segments';
  end if;
  if exists(
    select 1 from jsonb_array_elements(v_segments) as items(segment)
    where jsonb_typeof(segment)<>'object'
      or length(trim(coalesce(segment->>'text','')))=0
      or length(segment->>'text')>10000
      or case when coalesce(segment->>'start_seconds','') ~ '^([0-9]+)(\.[0-9]+)?$'
        then (segment->>'start_seconds')::numeric<0 else true end
  ) then raise exception 'Invalid transcript segment'; end if;
  if p_pdf_asset_id is not null and not exists(
    select 1 from public.media_assets where id=p_pdf_asset_id and status='Ready' and mime_type='application/pdf'
  ) then raise exception 'Invalid transcript PDF'; end if;
  if p_audio_asset_id is not null and not exists(
    select 1 from public.media_assets where id=p_audio_asset_id and status='Ready' and mime_type like 'audio/%'
  ) then raise exception 'Invalid transcript audio'; end if;
  if p_related_episode_id is not null then
    select series_id into v_series from public.series_episodes where id=p_related_episode_id;
    if not found then raise exception 'Invalid related episode'; end if;
    if p_related_series_id is not null and p_related_series_id<>v_series then
      raise exception 'Episode does not belong to selected series';
    end if;
  end if;
  v_series:=coalesce(p_related_series_id,v_series);
  if v_series is not null and not exists(
    select 1 from public.scientific_series s
    where s.id=v_series and s.deleted_at is null
      and (s.status='Published' or athari_private.can_manage_series(s.created_by))
  ) then raise exception 'Invalid related series'; end if;
  update public.transcripts set
    pdf_asset_id=p_pdf_asset_id,
    audio_asset_id=p_audio_asset_id,
    related_series_id=v_series,
    related_episode_id=p_related_episode_id,
    timed_segments=v_segments
  where content_id=p_content_id;
  if not found then raise exception 'Transcript details not found'; end if;
end $$;
revoke all on function public.admin_save_transcript_extras(uuid,uuid,uuid,uuid,uuid,jsonb) from public,anon;
grant execute on function public.admin_save_transcript_extras(uuid,uuid,uuid,uuid,uuid,jsonb) to authenticated;

-- Include transcript attachments in the same publication-aware asset gate used by
-- signed URLs and private Storage reads. Existing asset visibility is preserved.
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
  );
$$;
revoke all on function public.archive_asset(uuid) from public;
grant execute on function public.archive_asset(uuid) to anon,authenticated;

-- Search books by bibliographic metadata and any text extracted/provided by editors;
-- transcript body remains searchable. Binary PDF extraction/OCR is intentionally not assumed.
create or replace function public.archive_search(
  q text,
  section text default null,
  category uuid default null,
  newest boolean default true,
  page_offset integer default 0,
  page_size integer default 12
) returns table(id uuid,kind text,title text,slug text,summary text,published_at timestamptz,score real)
language sql stable security invoker set search_path='' as $$
  with query as (
    select plainto_tsquery('simple',public.normalize_arabic(left(coalesce(q,''),200))) as ts
  ), entries as (
    select c.id,c.kind::text kind,c.title,c.slug,c.summary,c.published_at,c.category_id,coalesce(b.display_order,0) as display_order,
      setweight(to_tsvector('simple',public.normalize_arabic(c.title)),'A')
      || to_tsvector('simple',public.normalize_arabic(concat_ws(' ',
        c.summary,c.description,cat.name,t.body,f.question,f.answer,
        b.author,b.editor,b.publisher,b.source,b.searchable_text,
        (select string_agg(g.name,' ') from public.content_tags ct join public.tags g on g.id=ct.tag_id where ct.content_id=c.id),
        (select string_agg(s.title,' ') from public.episode_content ec
          join public.series_episodes e on e.id=ec.episode_id
          join public.scientific_series s on s.id=e.series_id
          where ec.content_id=c.id and s.status='Published' and s.deleted_at is null)
      ))) doc
    from public.content_items c
    left join public.categories cat on cat.id=c.category_id
    left join public.transcripts t on t.content_id=c.id
    left join public.fatwas f on f.content_id=c.id
    left join public.books b on b.content_id=c.id
    where c.status='Published' and c.deleted_at is null and (c.published_at is null or c.published_at<=now())
    union all
    select s.id,'series',s.title,s.slug,s.description,s.created_at,s.category_id,0::integer as display_order,
      to_tsvector('simple',public.normalize_arabic(concat_ws(' ',s.title,s.description,cat.name)))
    from public.scientific_series s left join public.categories cat on cat.id=s.category_id
    where s.status='Published' and s.deleted_at is null
  )
  select e.id,e.kind,e.title,e.slug,e.summary,e.published_at,ts_rank(e.doc,query.ts)
  from entries e cross join query
  where (section is null or e.kind=section or (section='library' and e.kind in ('book','transcript')))
    and (category is null or e.category_id=category)
    and (trim(coalesce(q,''))='' or e.doc @@ query.ts)
  order by case when not newest then ts_rank(e.doc,query.ts) end desc nulls last,
    case when section='book' then e.display_order end asc nulls last,
    e.published_at desc nulls last,e.id
  limit greatest(1,least(coalesce(page_size,12),50))
  offset greatest(0,least(coalesce(page_offset,0),100000));
$$;
revoke all on function public.archive_search(text,text,uuid,boolean,integer,integer) from public;
grant execute on function public.archive_search(text,text,uuid,boolean,integer,integer) to anon,authenticated;

notify pgrst,'reload schema';
commit;
