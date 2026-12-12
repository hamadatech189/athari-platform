begin;
-- Enforce publication scheduling at the database boundary, not just in page queries.
create or replace function athari_private.visible_content(cid uuid) returns boolean language sql stable security definer set search_path='' as $$
 select exists(select 1 from public.content_items where id=cid and status='Published' and deleted_at is null and (published_at is null or published_at<=now()))
$$;
create or replace function athari_private.read_content(cid uuid) returns boolean language sql stable security definer set search_path='' as $$
 select exists(select 1 from public.content_items where id=cid and ((status='Published' and deleted_at is null and (published_at is null or published_at<=now())) or athari_private.can_edit(created_by)))
$$;
alter policy read_content on public.content_items using ((status='Published' and deleted_at is null and (published_at is null or published_at<=now())) or athari_private.can_edit(created_by));
revoke execute on function athari_private.visible_content(uuid),athari_private.read_content(uuid) from public;
grant execute on function athari_private.visible_content(uuid),athari_private.read_content(uuid) to anon,authenticated;
commit;
