-- Apply once to a fresh Supabase development project.
begin;
create schema athari_private;
revoke all on schema athari_private from public;
grant usage on schema athari_private to anon, authenticated;
create type public.admin_role as enum ('OWNER','PUBLISHER');
create type public.content_kind as enum ('audio','video','book','transcript','clip','fatwa');
create type public.content_status as enum ('Draft','Pending','Published','Archived');
create type public.media_status as enum ('Uploaded','Queued','Processing','Ready','Failed');
create table public.profiles (
 id uuid primary key references auth.users(id) on delete cascade,
 display_name text not null default '' check (length(display_name)<=120),
 created_at timestamptz not null default now()
);
create table public.user_roles (
 user_id uuid primary key references public.profiles(id) on delete restrict,
 role public.admin_role not null,
 active boolean not null default true,
 created_at timestamptz not null default now(),
 check(role <> 'OWNER' or active)
);
create unique index one_owner on public.user_roles(role) where role='OWNER';
create function athari_private.new_profile() returns trigger language plpgsql security definer set search_path='' as $$
begin insert into public.profiles(id) values(new.id) on conflict do nothing; return new; end $$;
create trigger athari_profile after insert on auth.users for each row execute function athari_private.new_profile();
insert into public.profiles(id) select id from auth.users on conflict do nothing;
create function athari_private.admin_role() returns public.admin_role language sql stable security definer set search_path='' as $$
 select role from public.user_roles where user_id=auth.uid() and active and auth.jwt()->>'aal'='aal2'
$$;
create function athari_private.is_owner() returns boolean language sql stable security definer set search_path='' as $$
 select coalesce(athari_private.admin_role()='OWNER',false)
$$;
create function athari_private.is_admin() returns boolean language sql stable security definer set search_path='' as $$
 select athari_private.admin_role() is not null
$$;
create function athari_private.can_edit(who uuid) returns boolean language sql stable security definer set search_path='' as $$
 select athari_private.is_owner() or coalesce(athari_private.admin_role()='PUBLISHER' and who=auth.uid(),false)
$$;
create table public.categories(id uuid primary key default gen_random_uuid(), name text not null check(length(trim(name))>0), slug text not null unique, parent_id uuid references public.categories(id) on delete restrict, check(id<>parent_id));
create table public.tags(id uuid primary key default gen_random_uuid(), name text not null unique check(length(trim(name))>0));
create table public.media_assets(
 id uuid primary key default gen_random_uuid(), created_by uuid references public.profiles(id) on delete restrict,
 provider text not null default 'supabase', bucket text not null, object_path text not null,
 mime_type text not null, size_bytes bigint not null check(size_bytes>0), duration_seconds numeric check(duration_seconds>=0),
 width int check(width>0), height int check(height>0), original_id uuid references public.media_assets(id) on delete restrict,
 status public.media_status not null default 'Uploaded', created_at timestamptz not null default now(),
 unique(provider,bucket,object_path), check(original_id<>id)
);
create table public.content_items(
 id uuid primary key default gen_random_uuid(), kind public.content_kind not null,
 title text not null check(length(trim(title)) between 1 and 500), slug text not null check(length(trim(slug)) between 1 and 250),
 summary text not null default '', description text not null default '', speaker text not null default 'الشيخ إمام بن علي الأثري',
 category_id uuid references public.categories(id) on delete restrict,
 cover_id uuid references public.media_assets(id) on delete restrict,
 status public.content_status not null default 'Draft', allow_download boolean not null default false,
 created_by uuid not null default auth.uid() references public.profiles(id) on delete restrict,
 created_at timestamptz not null default now(), updated_at timestamptz not null default now(),
 published_at timestamptz, deleted_at timestamptz, unique(kind,slug), unique(id,kind)
);
create table public.scientific_series(
 id uuid primary key default gen_random_uuid(), title text not null check(length(trim(title))>0), slug text not null unique,
 description text not null default '', speaker text not null default 'الشيخ إمام بن علي الأثري',
 category_id uuid references public.categories(id), cover_id uuid references public.media_assets(id),
 status public.content_status not null default 'Draft', display_order int not null default 0,
 starts_on date, ends_on date, created_by uuid not null default auth.uid() references public.profiles(id) on delete restrict,
 created_at timestamptz not null default now(), updated_at timestamptz not null default now(), deleted_at timestamptz,
 check(ends_on>=starts_on)
);
create table public.series_episodes(id uuid primary key default gen_random_uuid(), series_id uuid not null references public.scientific_series(id) on delete restrict, position int not null check(position>0), title text not null, unique(series_id,position));
create table public.episode_content(episode_id uuid references public.series_episodes(id) on delete restrict, content_id uuid references public.content_items(id) on delete restrict, primary key(episode_id,content_id));
create table public.content_tags(content_id uuid references public.content_items(id) on delete restrict, tag_id uuid references public.tags(id) on delete restrict, primary key(content_id,tag_id));
create table public.audio_lessons(content_id uuid primary key, kind public.content_kind generated always as ('audio'::public.content_kind) stored, asset_id uuid not null references public.media_assets(id) on delete restrict, recorded_on date, foreign key(content_id,kind) references public.content_items(id,kind) on delete restrict);
create table public.video_lessons(content_id uuid primary key, kind public.content_kind generated always as ('video'::public.content_kind) stored, asset_id uuid not null references public.media_assets(id) on delete restrict, recorded_on date, quality text, foreign key(content_id,kind) references public.content_items(id,kind) on delete restrict);
create table public.books(content_id uuid primary key, kind public.content_kind generated always as ('book'::public.content_kind) stored, asset_id uuid not null references public.media_assets(id) on delete restrict, author text not null, editor text, publisher text, page_count int check(page_count>0), issued_on date, foreign key(content_id,kind) references public.content_items(id,kind) on delete restrict);
create table public.transcripts(content_id uuid primary key, kind public.content_kind generated always as ('transcript'::public.content_kind) stored, body text not null check(length(trim(body))>0), related_content_id uuid references public.content_items(id) on delete restrict, foreign key(content_id,kind) references public.content_items(id,kind) on delete restrict);
create table public.daawa_clips(content_id uuid primary key, kind public.content_kind generated always as ('clip'::public.content_kind) stored, asset_id uuid not null references public.media_assets(id) on delete restrict, foreign key(content_id,kind) references public.content_items(id,kind) on delete restrict);
create table public.fatwas(content_id uuid primary key, kind public.content_kind generated always as ('fatwa'::public.content_kind) stored, question text not null check(length(trim(question))>0), answer text not null check(length(trim(answer))>0), source text not null check(length(trim(source))>0), reference text, issued_on date, attachment_id uuid references public.media_assets(id) on delete restrict, foreign key(content_id,kind) references public.content_items(id,kind) on delete restrict);
create table public.site_settings(key text primary key, value jsonb not null, is_public boolean not null default false, updated_at timestamptz not null default now());
create table public.content_views(content_id uuid primary key references public.content_items(id) on delete restrict, view_count bigint not null default 0 check(view_count>=0));
create table public.favorites(user_id uuid default auth.uid() references public.profiles(id) on delete cascade, content_id uuid references public.content_items(id) on delete restrict, created_at timestamptz not null default now(), primary key(user_id,content_id));
create table public.processing_jobs(id uuid primary key default gen_random_uuid(), asset_id uuid not null references public.media_assets(id) on delete restrict, status public.media_status not null default 'Queued', attempts int not null default 0 check(attempts>=0), error_message text, created_at timestamptz not null default now(), updated_at timestamptz not null default now());
create unique index one_active_job on public.processing_jobs(asset_id) where status in ('Queued','Processing');
create table public.audit_logs(id bigint generated always as identity primary key, actor_id uuid, action text not null, table_name text not null, old_data jsonb, new_data jsonb, created_at timestamptz not null default now());
create index content_list_idx on public.content_items(kind,status,published_at desc) where deleted_at is null;
create index content_author_idx on public.content_items(created_by);
create index content_category_idx on public.content_items(category_id);
create index episode_series_idx on public.series_episodes(series_id);
create index episode_content_reverse_idx on public.episode_content(content_id);
create index content_tags_reverse_idx on public.content_tags(tag_id);
create index audit_date_idx on public.audit_logs(created_at desc);
create index jobs_queue_idx on public.processing_jobs(status,created_at);
create index series_list_idx on public.scientific_series(status,display_order) where deleted_at is null;
create function athari_private.visible_content(cid uuid) returns boolean language sql stable security definer set search_path='' as $$
 select exists(select 1 from public.content_items where id=cid and status='Published' and deleted_at is null)
$$;
create function athari_private.edit_content(cid uuid) returns boolean language sql stable security definer set search_path='' as $$
 select exists(select 1 from public.content_items where id=cid and deleted_at is null and athari_private.can_edit(created_by))
$$;
create function athari_private.read_content(cid uuid) returns boolean language sql stable security definer set search_path='' as $$
 select exists(select 1 from public.content_items where id=cid and ((status='Published' and deleted_at is null) or athari_private.can_edit(created_by)))
$$;
create function athari_private.read_series(sid uuid) returns boolean language sql stable security definer set search_path='' as $$
 select exists(select 1 from public.scientific_series where id=sid and ((status='Published' and deleted_at is null) or athari_private.can_edit(created_by)))
$$;
create function athari_private.edit_series(sid uuid) returns boolean language sql stable security definer set search_path='' as $$
 select exists(select 1 from public.scientific_series where id=sid and deleted_at is null and athari_private.can_edit(created_by))
$$;
create function athari_private.read_episode(eid uuid) returns boolean language sql stable security definer set search_path='' as $$
 select exists(select 1 from public.series_episodes where id=eid and athari_private.read_series(series_id))
$$;
create function athari_private.edit_episode(eid uuid) returns boolean language sql stable security definer set search_path='' as $$
 select exists(select 1 from public.series_episodes where id=eid and athari_private.edit_series(series_id))
$$;
-- A single owner cannot be changed/deleted through application DML.
create function athari_private.protect_owner() returns trigger language plpgsql set search_path='' as $$
begin if old.role='OWNER' then raise exception 'Owner role is protected'; end if; if tg_op='DELETE' then return old; end if; if new.role='OWNER' then raise exception 'Owner promotion prohibited'; end if; return new; end $$;
create trigger protect_owner before update or delete on public.user_roles for each row execute function athari_private.protect_owner();
-- Prevent changing authorship, identifiers, and publisher soft-deletion.
create function athari_private.guard_parent() returns trigger language plpgsql set search_path='' as $$
begin
 if tg_op='UPDATE' then
  if new.id<>old.id or new.created_by<>old.created_by or new.created_at<>old.created_at then raise exception 'Immutable identity'; end if;
  if new.deleted_at is distinct from old.deleted_at and auth.uid() is not null and not athari_private.is_owner() then raise exception 'Owner only'; end if;
 end if;
 new.updated_at=now(); return new;
end $$;
create trigger guard_series before update on public.scientific_series for each row execute function athari_private.guard_parent();
create trigger guard_content before update on public.content_items for each row execute function athari_private.guard_parent();
create function athari_private.guard_publish() returns trigger language plpgsql set search_path='' as $$
declare ok boolean; aid uuid;
begin
 if tg_op='UPDATE' then if new.kind<>old.kind then raise exception 'Immutable content kind'; end if; end if;
 if new.status='Published' then
  if new.deleted_at is not null then raise exception 'Archive before deleting'; end if;
  case new.kind
   when 'audio' then select asset_id into aid from public.audio_lessons where content_id=new.id; ok:=found;
   when 'video' then select asset_id into aid from public.video_lessons where content_id=new.id; ok:=found;
   when 'book' then select asset_id into aid from public.books where content_id=new.id; ok:=found;
   when 'clip' then select asset_id into aid from public.daawa_clips where content_id=new.id; ok:=found;
   when 'transcript' then select exists(select 1 from public.transcripts where content_id=new.id) into ok;
   when 'fatwa' then select attachment_id into aid from public.fatwas where content_id=new.id; ok:=found;
  end case;
  if not coalesce(ok,false) then raise exception 'Content details required'; end if;
  if aid is not null and not exists(select 1 from public.media_assets where id=aid and status='Ready') then raise exception 'Media not ready'; end if;
  if new.cover_id is not null and not exists(select 1 from public.media_assets where id=new.cover_id and status='Ready') then raise exception 'Cover not ready'; end if;
  if tg_op='INSERT' then new.published_at=now(); elsif old.status<>'Published' then new.published_at=now(); else new.published_at=old.published_at; end if;
 else new.published_at=null; end if;
 return new;
end $$;
create trigger publish_guard before insert or update on public.content_items for each row execute function athari_private.guard_publish();
-- Published details are immutable until the parent is unpublished. Lock parent to serialize publish/edit.
create function athari_private.guard_detail() returns trigger language plpgsql security definer set search_path='' as $$
declare cid uuid; st public.content_status;
begin
 if tg_op='DELETE' then cid=old.content_id; else cid=new.content_id; end if;
 if tg_op='UPDATE' then if new.content_id<>old.content_id then raise exception 'Immutable content reference'; end if; end if;
 select status into st from public.content_items where id=cid for update;
 if st='Published' then raise exception 'Unpublish before editing details'; end if;
 if tg_op='DELETE' then return old; else return new; end if;
end $$;
create trigger guard_detail before insert or update or delete on public.audio_lessons for each row execute function athari_private.guard_detail();
create trigger guard_detail before insert or update or delete on public.video_lessons for each row execute function athari_private.guard_detail();
create trigger guard_detail before insert or update or delete on public.books for each row execute function athari_private.guard_detail();
create trigger guard_detail before insert or update or delete on public.transcripts for each row execute function athari_private.guard_detail();
create trigger guard_detail before insert or update or delete on public.daawa_clips for each row execute function athari_private.guard_detail();
create trigger guard_detail before insert or update or delete on public.fatwas for each row execute function athari_private.guard_detail();
-- Ready media is immutable for clients; actual processing uses a restricted backend in phase 6.
create function athari_private.audit_change() returns trigger language plpgsql security definer set search_path='' as $$
begin
 insert into public.audit_logs(actor_id,action,table_name,old_data,new_data) values(auth.uid(),tg_op,tg_table_name,case when tg_op='INSERT' then null else to_jsonb(old) end,case when tg_op='DELETE' then null else to_jsonb(new) end);
 if tg_op='DELETE' then return old; else return new; end if;
end $$;
alter table public.profiles enable row level security;
revoke all on public.profiles from public, anon, authenticated;
alter table public.user_roles enable row level security;
revoke all on public.user_roles from public, anon, authenticated;
create trigger audit_change after insert or update or delete on public.user_roles for each row execute function athari_private.audit_change();
alter table public.categories enable row level security;
revoke all on public.categories from public, anon, authenticated;
create trigger audit_change after insert or update or delete on public.categories for each row execute function athari_private.audit_change();
alter table public.tags enable row level security;
revoke all on public.tags from public, anon, authenticated;
create trigger audit_change after insert or update or delete on public.tags for each row execute function athari_private.audit_change();
alter table public.media_assets enable row level security;
revoke all on public.media_assets from public, anon, authenticated;
create trigger audit_change after insert or update or delete on public.media_assets for each row execute function athari_private.audit_change();
alter table public.content_items enable row level security;
revoke all on public.content_items from public, anon, authenticated;
create trigger audit_change after insert or update or delete on public.content_items for each row execute function athari_private.audit_change();
alter table public.scientific_series enable row level security;
revoke all on public.scientific_series from public, anon, authenticated;
create trigger audit_change after insert or update or delete on public.scientific_series for each row execute function athari_private.audit_change();
alter table public.series_episodes enable row level security;
revoke all on public.series_episodes from public, anon, authenticated;
create trigger audit_change after insert or update or delete on public.series_episodes for each row execute function athari_private.audit_change();
alter table public.episode_content enable row level security;
revoke all on public.episode_content from public, anon, authenticated;
create trigger audit_change after insert or update or delete on public.episode_content for each row execute function athari_private.audit_change();
alter table public.content_tags enable row level security;
revoke all on public.content_tags from public, anon, authenticated;
create trigger audit_change after insert or update or delete on public.content_tags for each row execute function athari_private.audit_change();
alter table public.audio_lessons enable row level security;
revoke all on public.audio_lessons from public, anon, authenticated;
create trigger audit_change after insert or update or delete on public.audio_lessons for each row execute function athari_private.audit_change();
alter table public.video_lessons enable row level security;
revoke all on public.video_lessons from public, anon, authenticated;
create trigger audit_change after insert or update or delete on public.video_lessons for each row execute function athari_private.audit_change();
alter table public.books enable row level security;
revoke all on public.books from public, anon, authenticated;
create trigger audit_change after insert or update or delete on public.books for each row execute function athari_private.audit_change();
alter table public.transcripts enable row level security;
revoke all on public.transcripts from public, anon, authenticated;
create trigger audit_change after insert or update or delete on public.transcripts for each row execute function athari_private.audit_change();
alter table public.daawa_clips enable row level security;
revoke all on public.daawa_clips from public, anon, authenticated;
create trigger audit_change after insert or update or delete on public.daawa_clips for each row execute function athari_private.audit_change();
alter table public.fatwas enable row level security;
revoke all on public.fatwas from public, anon, authenticated;
create trigger audit_change after insert or update or delete on public.fatwas for each row execute function athari_private.audit_change();
alter table public.site_settings enable row level security;
revoke all on public.site_settings from public, anon, authenticated;
create trigger audit_change after insert or update or delete on public.site_settings for each row execute function athari_private.audit_change();
alter table public.content_views enable row level security;
revoke all on public.content_views from public, anon, authenticated;
alter table public.favorites enable row level security;
revoke all on public.favorites from public, anon, authenticated;
alter table public.processing_jobs enable row level security;
revoke all on public.processing_jobs from public, anon, authenticated;
create trigger audit_change after insert or update or delete on public.processing_jobs for each row execute function athari_private.audit_change();
alter table public.audit_logs enable row level security;
revoke all on public.audit_logs from public, anon, authenticated;
grant select on public.content_items to anon, authenticated;
grant insert, update on public.content_items to authenticated;
create policy read_content on public.content_items for select to anon, authenticated using ((status='Published' and deleted_at is null) or athari_private.can_edit(created_by));
create policy insert_content on public.content_items for insert to authenticated with check ((select athari_private.is_admin()) and created_by=auth.uid() and deleted_at is null and status='Draft');
create policy update_content on public.content_items for update to authenticated using (athari_private.can_edit(created_by) and (deleted_at is null or (select athari_private.is_owner()))) with check (athari_private.can_edit(created_by) and (deleted_at is null or (select athari_private.is_owner())));
grant select on public.scientific_series to anon, authenticated;
grant insert, update on public.scientific_series to authenticated;
create policy read_content on public.scientific_series for select to anon, authenticated using ((status='Published' and deleted_at is null) or athari_private.can_edit(created_by));
create policy insert_content on public.scientific_series for insert to authenticated with check ((select athari_private.is_admin()) and created_by=auth.uid() and deleted_at is null and status='Draft');
create policy update_content on public.scientific_series for update to authenticated using (athari_private.can_edit(created_by) and (deleted_at is null or (select athari_private.is_owner()))) with check (athari_private.can_edit(created_by) and (deleted_at is null or (select athari_private.is_owner())));
grant select on public.categories to anon, authenticated;
grant insert, update, delete on public.categories to authenticated;
create policy read_all on public.categories for select to anon, authenticated using (true);
create policy owner_write on public.categories for all to authenticated using ((select athari_private.is_owner())) with check ((select athari_private.is_owner()));
grant select on public.tags to anon, authenticated;
grant insert, update, delete on public.tags to authenticated;
create policy read_all on public.tags for select to anon, authenticated using (true);
create policy owner_write on public.tags for all to authenticated using ((select athari_private.is_owner())) with check ((select athari_private.is_owner()));
grant select on public.audio_lessons to anon, authenticated;
grant insert, update, delete on public.audio_lessons to authenticated;
create policy read_detail on public.audio_lessons for select to anon, authenticated using (athari_private.read_content(content_id));
create policy write_detail on public.audio_lessons for all to authenticated using (athari_private.edit_content(content_id)) with check (athari_private.edit_content(content_id));
grant select on public.video_lessons to anon, authenticated;
grant insert, update, delete on public.video_lessons to authenticated;
create policy read_detail on public.video_lessons for select to anon, authenticated using (athari_private.read_content(content_id));
create policy write_detail on public.video_lessons for all to authenticated using (athari_private.edit_content(content_id)) with check (athari_private.edit_content(content_id));
grant select on public.books to anon, authenticated;
grant insert, update, delete on public.books to authenticated;
create policy read_detail on public.books for select to anon, authenticated using (athari_private.read_content(content_id));
create policy write_detail on public.books for all to authenticated using (athari_private.edit_content(content_id)) with check (athari_private.edit_content(content_id));
grant select on public.transcripts to anon, authenticated;
grant insert, update, delete on public.transcripts to authenticated;
create policy read_detail on public.transcripts for select to anon, authenticated using (athari_private.read_content(content_id));
create policy write_detail on public.transcripts for all to authenticated using (athari_private.edit_content(content_id)) with check (athari_private.edit_content(content_id));
grant select on public.daawa_clips to anon, authenticated;
grant insert, update, delete on public.daawa_clips to authenticated;
create policy read_detail on public.daawa_clips for select to anon, authenticated using (athari_private.read_content(content_id));
create policy write_detail on public.daawa_clips for all to authenticated using (athari_private.edit_content(content_id)) with check (athari_private.edit_content(content_id));
grant select on public.fatwas to anon, authenticated;
grant insert, update, delete on public.fatwas to authenticated;
create policy read_detail on public.fatwas for select to anon, authenticated using (athari_private.read_content(content_id));
create policy write_detail on public.fatwas for all to authenticated using (athari_private.edit_content(content_id)) with check (athari_private.edit_content(content_id));
grant select on public.content_tags to anon, authenticated;
grant insert, update, delete on public.content_tags to authenticated;
create policy read_links on public.content_tags for select to anon, authenticated using (athari_private.read_content(content_id));
create policy write_links on public.content_tags for all to authenticated using (athari_private.edit_content(content_id)) with check (athari_private.edit_content(content_id));
grant select on public.series_episodes to anon, authenticated;
grant insert, update, delete on public.series_episodes to authenticated;
create policy read_links on public.series_episodes for select to anon, authenticated using (athari_private.read_series(series_id));
create policy write_links on public.series_episodes for all to authenticated using (athari_private.edit_series(series_id)) with check (athari_private.edit_series(series_id));
grant select on public.episode_content to anon, authenticated;
grant insert, update, delete on public.episode_content to authenticated;
create policy read_links on public.episode_content for select to anon, authenticated using (athari_private.read_episode(episode_id) and athari_private.read_content(content_id));
create policy write_links on public.episode_content for all to authenticated using (athari_private.edit_episode(episode_id) and athari_private.read_content(content_id)) with check (athari_private.edit_episode(episode_id) and athari_private.read_content(content_id));
grant select on public.profiles to authenticated;
grant update(display_name) on public.profiles to authenticated;
create policy read_profile on public.profiles for select to authenticated using (id=auth.uid() or (select athari_private.is_owner()));
create policy edit_profile on public.profiles for update to authenticated using (id=auth.uid()) with check (id=auth.uid());
grant select on public.user_roles to authenticated;
create policy read_roles on public.user_roles for select to authenticated using (user_id=auth.uid() or (select athari_private.is_owner()));
grant select on public.media_assets to authenticated;
create policy read_media on public.media_assets for select to authenticated using ((select athari_private.is_owner()) or ((select athari_private.is_admin()) and (created_by=auth.uid() or status='Ready')));
grant select on public.processing_jobs to authenticated;
create policy read_jobs on public.processing_jobs for select to authenticated using ((select athari_private.is_owner()) or ((select athari_private.is_admin()) and exists(select 1 from public.media_assets m where m.id=asset_id and m.created_by=auth.uid())));
grant select on public.site_settings to anon, authenticated;
grant insert, update, delete on public.site_settings to authenticated;
create policy read_settings on public.site_settings for select to anon, authenticated using (is_public or (select athari_private.is_owner()));
create policy write_settings on public.site_settings for all to authenticated using ((select athari_private.is_owner())) with check ((select athari_private.is_owner()));
grant select on public.content_views to anon, authenticated;
create policy read_views on public.content_views for select to anon, authenticated using (athari_private.visible_content(content_id) or (select athari_private.is_owner()));
grant select, insert, delete on public.favorites to authenticated;
create policy read_fav on public.favorites for select to authenticated using (user_id=auth.uid());
create policy add_fav on public.favorites for insert to authenticated with check (user_id=auth.uid() and athari_private.visible_content(content_id));
create policy remove_fav on public.favorites for delete to authenticated using (user_id=auth.uid());
grant select on public.audit_logs to authenticated;
create policy owner_audit on public.audit_logs for select to authenticated using ((select athari_private.is_owner()));
-- Arabic text normalization, searchable indexes, no external extension required.
create function public.normalize_arabic(input text) returns text language sql immutable strict set search_path='' as $$
 select lower(translate(regexp_replace(input,'[ًٌٍَُِّْٰـ]','','g'),'أإآٱى','ااااي'))
$$;
create index content_search_idx on public.content_items using gin(to_tsvector('simple'::regconfig,public.normalize_arabic(title||' '||summary||' '||description)));
create index transcript_search_idx on public.transcripts using gin(to_tsvector('simple'::regconfig,public.normalize_arabic(body)));
create index fatwa_search_idx on public.fatwas using gin(to_tsvector('simple'::regconfig,public.normalize_arabic(question||' '||answer)));
-- Revoke default function execution. Only narrowly scoped RLS helpers are exposed to DB roles.
revoke execute on all functions in schema athari_private from public, anon, authenticated;
grant execute on function athari_private.admin_role() to anon, authenticated;
grant execute on function athari_private.is_owner() to anon, authenticated;
grant execute on function athari_private.is_admin() to anon, authenticated;
grant execute on function athari_private.can_edit(uuid) to anon, authenticated;
grant execute on function athari_private.visible_content(uuid) to anon, authenticated;
grant execute on function athari_private.edit_content(uuid) to anon, authenticated;
grant execute on function athari_private.read_content(uuid) to anon, authenticated;
grant execute on function athari_private.read_series(uuid) to anon, authenticated;
grant execute on function athari_private.edit_series(uuid) to anon, authenticated;
grant execute on function athari_private.read_episode(uuid) to anon, authenticated;
grant execute on function athari_private.edit_episode(uuid) to anon, authenticated;
revoke execute on function public.normalize_arabic(text) from public;
grant execute on function public.normalize_arabic(text) to anon, authenticated;
commit;
