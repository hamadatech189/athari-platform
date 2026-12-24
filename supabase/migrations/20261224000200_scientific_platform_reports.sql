-- Non-destructive real reporting without educational courses.
begin;
create or replace function public.admin_platform_summary()
returns jsonb
language plpgsql stable security definer set search_path='' as $$
declare result jsonb;
begin
 if auth.uid() is null or not (
  athari_private.admin_has_permission('users.view')
  or athari_private.admin_has_permission('dashboard.view')
 ) then raise exception 'Access denied' using errcode='42501'; end if;
 select jsonb_build_object(
  'members',(select count(*) from public.profiles),
  'books',(select count(*) from public.content_items where kind='book' and status='Published' and deleted_at is null),
  'audio',(select count(*) from public.content_items where kind='audio' and status='Published' and deleted_at is null),
  'video',(select count(*) from public.content_items where kind='video' and status='Published' and deleted_at is null),
  'fatwas',(select count(*) from public.content_items where kind='fatwa' and status='Published' and deleted_at is null),
  'transcripts',(select count(*) from public.content_items where kind='transcript' and status='Published' and deleted_at is null),
  'series',(select count(*) from public.scientific_series where status='Published' and deleted_at is null),
  'pending_fatwas',(select count(*) from public.fatwa_submissions where status in ('pending','in_review')),
  'pending_comments',(select count(*) from public.content_comments where status='pending'),
  'open_reports',(select count(*) from public.content_reports where status in ('open','in_review')),
  'content_views',(select count(*) from public.content_views),
  'active_announcements',(select count(*) from public.announcements where is_active and (starts_at is null or starts_at<=now()) and (ends_at is null or ends_at>now()))
 ) into result;
 return result;
end $$;
revoke all on function public.admin_platform_summary() from public,anon,authenticated;
grant execute on function public.admin_platform_summary() to authenticated;
notify pgrst,'reload schema';
commit;
