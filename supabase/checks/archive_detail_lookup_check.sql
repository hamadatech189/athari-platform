begin;
set local role anon;
select c.title,c.kind,c.slug,c.id,
       exists(select 1 from public.archive_detail_lookup(c.kind::text,c.slug)) as slug_ok,
       exists(select 1 from public.archive_detail_lookup(c.kind::text,'~'||c.id::text)) as id_ok
from public.content_items c
where c.status='Published' and c.deleted_at is null and (c.published_at is null or c.published_at<=now())
order by c.created_at desc limit 20;
rollback;
