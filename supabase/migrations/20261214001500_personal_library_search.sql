begin;

-- Authenticated readers can resume audio/video on their own devices.
create table if not exists public.media_progress (
  user_id uuid not null references public.profiles(id) on delete cascade,
  content_id uuid not null references public.content_items(id) on delete restrict,
  position_seconds numeric(12,3) not null default 0 check(position_seconds >= 0 and position_seconds <= 86400),
  duration_seconds numeric(12,3) check(duration_seconds is null or (duration_seconds >= 0 and duration_seconds <= 86400)),
  updated_at timestamptz not null default now(),
  primary key(user_id,content_id)
);
create index if not exists media_progress_user_updated_idx
  on public.media_progress(user_id,updated_at desc);
alter table public.media_progress enable row level security;
revoke all on public.media_progress from public,anon,authenticated;
grant select,insert,update on public.media_progress to authenticated;
drop policy if exists own_media_progress on public.media_progress;
create policy own_media_progress on public.media_progress for all to authenticated
  using (
    user_id=auth.uid()
    and exists (
      select 1 from public.content_items c
      where c.id=content_id and c.kind in ('audio','video','clip')
        and c.status='Published' and c.deleted_at is null
        and (c.published_at is null or c.published_at<=now())
    )
  )
  with check (
    user_id=auth.uid()
    and exists (
      select 1 from public.content_items c
      where c.id=content_id and c.kind in ('audio','video','clip')
        and c.status='Published' and c.deleted_at is null
        and (c.published_at is null or c.published_at<=now())
    )
  );

-- Private, user-owned reading/listening collections.
create table if not exists public.library_lists (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  name text not null check(length(trim(name)) between 1 and 80),
  description text not null default '' check(length(description)<=300),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index if not exists library_lists_user_updated_idx
  on public.library_lists(user_id,updated_at desc);
create unique index if not exists library_lists_user_name_idx
  on public.library_lists(user_id,lower(name));
alter table public.library_lists enable row level security;
revoke all on public.library_lists from public,anon,authenticated;
grant select,insert,update,delete on public.library_lists to authenticated;
drop policy if exists own_library_lists on public.library_lists;
create policy own_library_lists on public.library_lists for all to authenticated
  using(user_id=auth.uid())
  with check(user_id=auth.uid());

create table if not exists public.library_list_items (
  list_id uuid not null references public.library_lists(id) on delete cascade,
  content_id uuid not null references public.content_items(id) on delete restrict,
  position integer not null default 0 check(position>=0),
  created_at timestamptz not null default now(),
  primary key(list_id,content_id)
);
create index if not exists library_list_items_content_idx
  on public.library_list_items(content_id);
alter table public.library_list_items enable row level security;
revoke all on public.library_list_items from public,anon,authenticated;
grant select,insert,update,delete on public.library_list_items to authenticated;
drop policy if exists own_library_list_items on public.library_list_items;
create policy own_library_list_items on public.library_list_items for select to authenticated
  using(exists(select 1 from public.library_lists l where l.id=list_id and l.user_id=auth.uid()));
create policy own_library_list_items_insert on public.library_list_items for insert to authenticated
  with check(
    exists(select 1 from public.library_lists l where l.id=list_id and l.user_id=auth.uid())
    and exists(select 1 from public.content_items c where c.id=content_id
      and c.status='Published' and c.deleted_at is null
      and (c.published_at is null or c.published_at<=now()))
  );
create policy own_library_list_items_update on public.library_list_items for update to authenticated
  using(exists(select 1 from public.library_lists l where l.id=list_id and l.user_id=auth.uid()))
  with check(exists(select 1 from public.library_lists l where l.id=list_id and l.user_id=auth.uid()));
create policy own_library_list_items_delete on public.library_list_items for delete to authenticated
  using(exists(select 1 from public.library_lists l where l.id=list_id and l.user_id=auth.uid()));

-- Enforce a bounded number of private collections at the database boundary.
create or replace function athari_private.guard_library_list()
returns trigger language plpgsql security definer set search_path='' as $$
declare list_count integer; owner_id uuid:=auth.uid();
begin
  if owner_id is null or new.user_id<>owner_id then raise exception 'Access denied'; end if;
  if tg_op='INSERT' then
    perform pg_advisory_xact_lock(hashtextextended(owner_id::text,15015));
    select count(*) into list_count from public.library_lists l where l.user_id=owner_id;
    if list_count>=50 then raise exception 'Library list limit reached'; end if;
  end if;
  return new;
end $$;
drop trigger if exists guard_library_list on public.library_lists;
create trigger guard_library_list before insert or update on public.library_lists
  for each row execute function athari_private.guard_library_list();
revoke all on function athari_private.guard_library_list() from public,anon,authenticated;

-- Enforce a bounded collection size even when clients bypass the web API.
create or replace function athari_private.guard_library_list_item()
returns trigger language plpgsql security definer set search_path='' as $$
declare owner_id uuid; item_count integer;
begin
  select l.user_id into owner_id from public.library_lists l where l.id=new.list_id for update;
  if owner_id is null or auth.uid() is null or owner_id<>auth.uid() then raise exception 'Access denied'; end if;
  if not exists(select 1 from public.content_items c where c.id=new.content_id
    and c.status='Published' and c.deleted_at is null
    and (c.published_at is null or c.published_at<=now())) then
    raise exception 'Content is not available';
  end if;
  if tg_op='INSERT' or (tg_op='UPDATE' and new.list_id<>old.list_id) then
    select count(*) into item_count from public.library_list_items i where i.list_id=new.list_id;
    if item_count>=100 then raise exception 'Library list limit reached'; end if;
  end if;
  return new;
end $$;
drop trigger if exists guard_library_list_item on public.library_list_items;
create trigger guard_library_list_item before insert or update on public.library_list_items
  for each row execute function athari_private.guard_library_list_item();
revoke all on function athari_private.guard_library_list_item() from public,anon,authenticated;

-- Upgrade the existing unified search: retain its signature and visibility rules,
-- but weight titles and use OR-token fallback for Arabic phrase variations.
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
  where (section is null or r.kind=section or (section='library' and r.kind in ('book','transcript')))
    and (category is null or r.category_id=category)
  order by case when not newest then r.relevance end desc nulls last,
    case when section='book' then r.display_order end asc nulls last,
    r.published_at desc nulls last,r.id
  limit greatest(1,least(coalesce(page_size,12),50))
  offset greatest(0,least(coalesce(page_offset,0),100000));
$$;
revoke all on function public.archive_search(text,text,uuid,boolean,integer,integer) from public;
grant execute on function public.archive_search(text,text,uuid,boolean,integer,integer) to anon,authenticated;

notify pgrst,'reload schema';
commit;
