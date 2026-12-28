-- Apply only to the reviewed Athari database, after backup and staging validation.
-- Keeps visitor question submission and member comments/reports; prevents clients
-- supplying moderator-only fields by addressing grants and RLS independently.
-- Existing rows, update policies, staff permissions and visibility are unchanged.
begin;
set local lock_timeout = '5s';

revoke insert on public.fatwa_submissions from public, anon, authenticated;
grant insert (user_id,full_name,email,phone,category_id,topic,question)
  on public.fatwa_submissions to anon, authenticated;
alter policy fatwa_submit_visitor on public.fatwa_submissions
  with check (
    (user_id is null or user_id=(select auth.uid()))
    and status='pending' and answer is null
    and answered_by is null and answered_at is null
    and published_content_id is null and notify_requester is true
  );

revoke insert on public.content_comments from public, anon, authenticated;
grant insert (content_id,user_id,body) on public.content_comments to authenticated;
alter policy comments_insert on public.content_comments
  with check (
    user_id=(select auth.uid()) and status='pending' and reviewed_by is null
    and exists (select 1 from public.content_items c
      where c.id=content_comments.content_id and c.status='Published'
      and c.deleted_at is null and c.comments_enabled
      and (c.published_at is null or c.published_at<=now()))
  );

revoke insert on public.content_reports from public, anon, authenticated;
grant insert (reporter_id,target_type,target_id,reason)
  on public.content_reports to authenticated;
alter policy reports_insert on public.content_reports
  with check (reporter_id=(select auth.uid()) and status='open' and admin_note='');
commit;
