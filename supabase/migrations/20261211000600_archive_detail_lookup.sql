begin;
-- Lookup using exact slug or a stable UUID prefixed with ~. Retain RLS.
create or replace function public.archive_detail_lookup(p_kind text,p_key text)
returns table(id uuid,kind text,title text,slug text,summary text,description text,speaker text,category_id uuid,cover_id uuid,allow_download boolean,published_at timestamptz)
language sql stable security invoker set search_path='' as $$
 select c.id,c.kind::text,c.title,c.slug,c.summary,c.description,c.speaker,c.category_id,c.cover_id,c.allow_download,c.published_at
 from public.content_items c
 where c.kind::text=p_kind and c.status='Published' and c.deleted_at is null
 and (c.published_at is null or c.published_at<=now())
 and (case when left(p_key,1)='~' then c.id::text=substring(p_key from 2) else c.slug=p_key end);
$$;
revoke all on function public.archive_detail_lookup(text,text) from public;
grant execute on function public.archive_detail_lookup(text,text) to anon,authenticated;
notify pgrst,'reload schema';
commit;
