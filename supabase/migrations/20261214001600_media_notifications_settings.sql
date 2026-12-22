begin;

-- User-controlled in-app notification preferences. All categories are opt-in.
create table if not exists public.notification_preferences (
  user_id uuid primary key references public.profiles(id) on delete cascade,
  new_books boolean not null default false,
  new_transcripts boolean not null default false,
  new_audio boolean not null default false,
  new_video boolean not null default false,
  new_fatwas boolean not null default false,
  new_clips boolean not null default false,
  new_series boolean not null default false,
  live_stream boolean not null default false,
  updated_at timestamptz not null default now()
);

create table if not exists public.user_notifications (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references public.profiles(id) on delete cascade,
  event_key text not null check(length(event_key) between 1 and 200),
  notification_type text not null check(notification_type in ('content','series','live')),
  title text not null check(length(title) between 1 and 220),
  body text not null default '' check(length(body)<=500),
  href text not null check(href like '/%' and href not like '//%'),
  content_id uuid references public.content_items(id) on delete set null,
  created_at timestamptz not null default now(),
  read_at timestamptz,
  unique(user_id,event_key)
);
create index if not exists user_notifications_unread_idx
  on public.user_notifications(user_id,created_at desc) where read_at is null;
create index if not exists user_notifications_history_idx
  on public.user_notifications(user_id,created_at desc);

alter table public.notification_preferences enable row level security;
alter table public.user_notifications enable row level security;
revoke all on public.notification_preferences from public,anon,authenticated;
revoke all on public.user_notifications from public,anon,authenticated;
grant select,update on public.notification_preferences to authenticated;
grant select,update(read_at) on public.user_notifications to authenticated;
create policy own_notification_preferences on public.notification_preferences
  for select to authenticated using(user_id=auth.uid());
create policy update_own_notification_preferences on public.notification_preferences
  for update to authenticated using(user_id=auth.uid()) with check(user_id=auth.uid());
create policy read_own_notifications on public.user_notifications
  for select to authenticated using(user_id=auth.uid());
create policy mark_own_notifications_read on public.user_notifications
  for update to authenticated using(user_id=auth.uid()) with check(user_id=auth.uid());

create or replace function athari_private.ensure_notification_preferences()
returns trigger language plpgsql security definer set search_path='' as $$
begin
  insert into public.notification_preferences(user_id) values(new.id) on conflict(user_id) do nothing;
  return new;
end $$;
drop trigger if exists ensure_notification_preferences on public.profiles;
create trigger ensure_notification_preferences after insert on public.profiles
  for each row execute function athari_private.ensure_notification_preferences();
revoke all on function athari_private.ensure_notification_preferences() from public,anon,authenticated;
insert into public.notification_preferences(user_id)
select p.id from public.profiles p on conflict(user_id) do nothing;

-- Notifications are created only for users who explicitly opted in to the content type.
create or replace function athari_private.notify_published_content()
returns trigger language plpgsql security definer set search_path='' as $$
declare section_path text;
begin
  if new.status<>'Published' or (tg_op='UPDATE' and old.status='Published') then return new; end if;
  section_path:=case new.kind
    when 'book' then 'books'
    when 'transcript' then 'transcripts'
    when 'audio' then 'audio'
    when 'video' then 'video'
    when 'fatwa' then 'fatwas'
    when 'clip' then 'clips'
  end;
  insert into public.user_notifications(user_id,event_key,notification_type,title,body,href,content_id)
  select p.user_id,'content:'||new.id::text,'content',
    'مادة جديدة: '||left(new.title,190),left(coalesce(new.summary,''),500),
    '/'||section_path||'/'||new.slug,new.id
  from public.notification_preferences p
  where case new.kind
    when 'book' then p.new_books
    when 'transcript' then p.new_transcripts
    when 'audio' then p.new_audio
    when 'video' then p.new_video
    when 'fatwa' then p.new_fatwas
    when 'clip' then p.new_clips
    else false
  end
  on conflict(user_id,event_key) do nothing;
  return new;
end $$;
drop trigger if exists notify_published_content on public.content_items;
create trigger notify_published_content after insert or update of status on public.content_items
  for each row execute function athari_private.notify_published_content();
revoke all on function athari_private.notify_published_content() from public,anon,authenticated;

create or replace function athari_private.notify_published_series()
returns trigger language plpgsql security definer set search_path='' as $$
begin
  if new.status<>'Published' or (tg_op='UPDATE' and old.status='Published') then return new; end if;
  insert into public.user_notifications(user_id,event_key,notification_type,title,body,href)
  select p.user_id,'series:'||new.id::text,'series',
    'سلسلة علمية جديدة: '||left(new.title,185),left(coalesce(new.description,''),500),
    '/series/'||new.slug
  from public.notification_preferences p where p.new_series
  on conflict(user_id,event_key) do nothing;
  return new;
end $$;
drop trigger if exists notify_published_series on public.scientific_series;
create trigger notify_published_series after insert or update of status on public.scientific_series
  for each row execute function athari_private.notify_published_series();
revoke all on function athari_private.notify_published_series() from public,anon,authenticated;

create or replace function athari_private.notify_live_stream_start()
returns trigger language plpgsql security definer set search_path='' as $$
declare was_active boolean:=false; is_active boolean:=false; stream_title text;
begin
  if new.key<>'live_stream' or not new.is_public then return new; end if;
  is_active:=coalesce(new.value->>'active','false')='true';
  if tg_op='UPDATE' then was_active:=old.key='live_stream' and coalesce(old.value->>'active','false')='true'; end if;
  if not is_active or was_active then return new; end if;
  stream_title:=coalesce(nullif(left(new.value->>'title',180),''),'البث المباشر');
  insert into public.user_notifications(user_id,event_key,notification_type,title,body,href)
  select p.user_id,'live:'||coalesce(new.updated_at::text,clock_timestamp()::text),'live',
    'بدأ البث المباشر: '||stream_title,'يمكنك متابعة البث الآن.','/live'
  from public.notification_preferences p where p.live_stream
  on conflict(user_id,event_key) do nothing;
  return new;
end $$;
drop trigger if exists notify_live_stream_start on public.site_settings;
create trigger notify_live_stream_start after insert or update of value,is_public on public.site_settings
  for each row execute function athari_private.notify_live_stream_start();
revoke all on function athari_private.notify_live_stream_start() from public,anon,authenticated;

-- A permission-checked, read-only usage report. It prevents accidental deletion of
-- files referenced by published or draft content by exposing every known relation.
create or replace function public.admin_media_usage(p_assets uuid[])
returns table(asset_id uuid,reference_type text,reference_id uuid,title text,href text)
language plpgsql stable security definer set search_path='' as $$
begin
  if auth.uid() is null or not athari_private.is_admin()
     or not athari_private.admin_has_permission('media.manage') then
    raise exception 'Access denied';
  end if;
  if coalesce(array_length(p_assets,1),0)>200 then raise exception 'Too many assets'; end if;
  return query
  select c.cover_id,'غلاف مادة'::text,c.id,c.title,
    '/'||case c.kind when 'book' then 'books' when 'transcript' then 'transcripts' when 'fatwa' then 'fatwas' when 'clip' then 'clips' else c.kind::text end||'/'||c.slug
  from public.content_items c where c.cover_id=any(p_assets)
  union all
  select a.asset_id,'ملف صوتي'::text,c.id,c.title,'/audio/'||c.slug
  from public.audio_lessons a join public.content_items c on c.id=a.content_id where a.asset_id=any(p_assets)
  union all
  select a.asset_id,'ملف مرئي'::text,c.id,c.title,'/video/'||c.slug
  from public.video_lessons a join public.content_items c on c.id=a.content_id where a.asset_id=any(p_assets)
  union all
  select b.asset_id,'ملف كتاب'::text,c.id,c.title,'/books/'||c.slug
  from public.books b join public.content_items c on c.id=b.content_id where b.asset_id=any(p_assets)
  union all
  select a.asset_id,'مقطع دعوي'::text,c.id,c.title,'/clips/'||c.slug
  from public.daawa_clips a join public.content_items c on c.id=a.content_id where a.asset_id=any(p_assets)
  union all
  select t.pdf_asset_id,'ملف PDF للتفريغ'::text,c.id,c.title,'/transcripts/'||c.slug
  from public.transcripts t join public.content_items c on c.id=t.content_id where t.pdf_asset_id=any(p_assets)
  union all
  select t.audio_asset_id,'تسجيل التفريغ'::text,c.id,c.title,'/transcripts/'||c.slug
  from public.transcripts t join public.content_items c on c.id=t.content_id where t.audio_asset_id=any(p_assets)
  union all
  select f.attachment_id,'مرفق فتوى'::text,c.id,c.title,'/fatwas/'||c.slug
  from public.fatwas f join public.content_items c on c.id=f.content_id where f.attachment_id=any(p_assets)
  union all
  select s.cover_id,'غلاف سلسلة'::text,s.id,s.title,'/series/'||s.slug
  from public.scientific_series s where s.cover_id=any(p_assets)
  union all
  select cat.cover_id,'صورة تصنيف'::text,cat.id,cat.name,'/books'
  from public.categories cat where cat.cover_id=any(p_assets)
  union all
  select case when s.value->>'logo_id' ~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$' then (s.value->>'logo_id')::uuid end,
    'شعار الموقع'::text,null::uuid,'هوية المنصة','/operations'
  from public.site_settings s where s.key='site_identity' and s.is_public
    and s.value->>'logo_id'=any(select asset_id::text from unnest(p_assets) as assets(asset_id))
  union all
  select case when s.value->>'hero_id' ~* '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$' then (s.value->>'hero_id')::uuid end,
    'صورة الواجهة الرئيسية'::text,null::uuid,'هوية المنصة','/operations'
  from public.site_settings s where s.key='site_identity' and s.is_public
    and s.value->>'hero_id'=any(select asset_id::text from unnest(p_assets) as assets(asset_id));
end $$;
revoke all on function public.admin_media_usage(uuid[]) from public,anon;
grant execute on function public.admin_media_usage(uuid[]) to authenticated;

notify pgrst,'reload schema';
commit;
