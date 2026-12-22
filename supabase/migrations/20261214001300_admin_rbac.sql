begin;

-- Additive RBAC layer. The legacy OWNER/PUBLISHER enum remains intact so existing
-- sessions, policies and integrations continue to work during the transition.
create table public.admin_permissions (
  permission_key text primary key,
  label text not null,
  group_name text not null
);

create table public.admin_roles (
  id uuid primary key default gen_random_uuid(),
  slug text not null unique check (slug ~ '^[a-z][a-z0-9_-]{1,63}$'),
  name text not null check (length(trim(name)) between 2 and 100),
  description text not null default '',
  is_system boolean not null default false,
  assignable boolean not null default true,
  active boolean not null default true,
  created_by uuid references public.profiles(id) on delete restrict,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table public.admin_role_permissions (
  role_id uuid not null references public.admin_roles(id) on delete cascade,
  permission_key text not null references public.admin_permissions(permission_key) on delete restrict,
  created_at timestamptz not null default now(),
  primary key (role_id, permission_key)
);

alter table public.user_roles
  add column role_id uuid references public.admin_roles(id) on delete restrict;

create table public.admin_invitations (
  id uuid primary key default gen_random_uuid(),
  email text not null check (email = lower(trim(email))),
  role_id uuid not null references public.admin_roles(id) on delete restrict,
  token_hash text not null unique check (token_hash ~ '^[a-f0-9]{64}$'),
  created_by uuid not null references public.profiles(id) on delete restrict,
  created_at timestamptz not null default now(),
  expires_at timestamptz not null default (now() + interval '7 days'),
  accepted_at timestamptz,
  accepted_by uuid references public.profiles(id) on delete restrict,
  revoked_at timestamptz,
  check (expires_at > created_at)
);
create index admin_invitations_email_idx on public.admin_invitations(email, created_at desc);
create index user_roles_role_id_idx on public.user_roles(role_id) where role_id is not null;

insert into public.admin_permissions(permission_key,label,group_name) values
 ('dashboard.view','عرض لوحة المعلومات','عام'),
 ('content.view','عرض المحتوى','المحتوى'),
 ('content.view_all','عرض جميع المواد','المحتوى'),
 ('content.create','إضافة مواد','المحتوى'),
 ('content.edit_own','تعديل المواد الخاصة','المحتوى'),
 ('content.edit_all','تعديل جميع المواد','المحتوى'),
 ('content.publish','نشر المواد','المحتوى'),
 ('content.review','مراجعة المواد','المحتوى'),
 ('content.archive','أرشفة المواد','المحتوى'),
 ('content.delete','نقل المواد إلى سلة المحذوفات','المحتوى'),
 ('content.manage.audio','إدارة الدروس الصوتية','المحتوى'),
 ('content.manage.video','إدارة الدروس المرئية','المحتوى'),
 ('content.manage.book','إدارة الكتب','المحتوى'),
 ('content.manage.transcript','إدارة التفريغات','المحتوى'),
 ('content.manage.clip','إدارة المقاطع الدعوية','المحتوى'),
 ('content.manage.fatwa','إدارة الفتاوى','المحتوى'),
 ('series.manage','إدارة السلاسل العلمية','المحتوى'),
 ('media.manage','إدارة الوسائط','الوسائط'),
 ('taxonomy.manage','إدارة التصنيفات والكلمات المفتاحية','المحتوى'),
 ('users.view','عرض المستخدمين','المستخدمون'),
 ('users.manage','إدارة المستخدمين','المستخدمون'),
 ('admins.manage','إدارة فريق المنصة','الإدارة'),
 ('roles.manage','إدارة الأدوار والصلاحيات','الإدارة'),
 ('audit.view','عرض سجل النشاط','الإدارة'),
 ('settings.manage','إدارة إعدادات المنصة','الإعدادات'),
 ('operations.manage','إدارة التشغيل والصيانة','النظام')
on conflict (permission_key) do update set label=excluded.label, group_name=excluded.group_name;

insert into public.admin_roles(slug,name,description,is_system,assignable) values
 ('owner','مالك المنصة','الدور الأعلى المحمي؛ لا يُسند من شاشة الإدارة.',true,false),
 ('general_manager','مدير عام','إدارة المحتوى والأقسام والمستخدمين وفق الصلاحيات.',true,true),
 ('content_manager','مدير محتوى','إدارة المحتوى العلمي والأقسام المرتبطة به.',true,true),
 ('publisher','ناشر','إضافة وتعديل المواد ونشرها.',true,true),
 ('reviewer','مراجع','مراجعة المواد واعتماد ما تسمح به الصلاحيات.',true,true),
 ('books_manager','مسؤول كتب','إدارة الكتب والملفات المرتبطة بها.',true,true),
 ('audio_manager','مسؤول صوتيات','إدارة الدروس والتسجيلات الصوتية.',true,true),
 ('video_manager','مسؤول مرئيات','إدارة الدروس والفيديوهات.',true,true)
on conflict (slug) do update set name=excluded.name, description=excluded.description, is_system=true, assignable=excluded.assignable;

-- Preserve all existing publishers by mapping them to the compatible publisher role.
update public.user_roles ur
set role_id = r.id
from public.admin_roles r
where r.slug='publisher' and ur.role='PUBLISHER' and ur.role_id is null;

-- Seed role permissions idempotently. The owner role is informational and never assignable.
with grants(slug, permission_key) as (values
 ('owner','dashboard.view'),('owner','content.view'),('owner','content.view_all'),('owner','content.create'),('owner','content.edit_own'),('owner','content.edit_all'),('owner','content.publish'),('owner','content.review'),('owner','content.archive'),('owner','content.delete'),('owner','content.manage.audio'),('owner','content.manage.video'),('owner','content.manage.book'),('owner','content.manage.transcript'),('owner','content.manage.clip'),('owner','content.manage.fatwa'),('owner','series.manage'),('owner','media.manage'),('owner','taxonomy.manage'),('owner','users.view'),('owner','users.manage'),('owner','admins.manage'),('owner','roles.manage'),('owner','audit.view'),('owner','settings.manage'),('owner','operations.manage'),
 ('general_manager','dashboard.view'),('general_manager','content.view'),('general_manager','content.view_all'),('general_manager','content.create'),('general_manager','content.edit_all'),('general_manager','content.publish'),('general_manager','content.review'),('general_manager','content.archive'),('general_manager','content.manage.audio'),('general_manager','content.manage.video'),('general_manager','content.manage.book'),('general_manager','content.manage.transcript'),('general_manager','content.manage.clip'),('general_manager','content.manage.fatwa'),('general_manager','series.manage'),('general_manager','media.manage'),('general_manager','taxonomy.manage'),('general_manager','users.view'),('general_manager','users.manage'),('general_manager','audit.view'),
 ('content_manager','dashboard.view'),('content_manager','content.view'),('content_manager','content.view_all'),('content_manager','content.create'),('content_manager','content.edit_all'),('content_manager','content.publish'),('content_manager','content.review'),('content_manager','content.archive'),('content_manager','content.manage.audio'),('content_manager','content.manage.video'),('content_manager','content.manage.book'),('content_manager','content.manage.transcript'),('content_manager','content.manage.clip'),('content_manager','content.manage.fatwa'),('content_manager','series.manage'),('content_manager','media.manage'),('content_manager','taxonomy.manage'),
 ('publisher','dashboard.view'),('publisher','content.view'),('publisher','content.create'),('publisher','content.edit_own'),('publisher','content.publish'),('publisher','content.manage.audio'),('publisher','content.manage.video'),('publisher','content.manage.book'),('publisher','content.manage.transcript'),('publisher','content.manage.clip'),('publisher','content.manage.fatwa'),('publisher','series.manage'),('publisher','media.manage'),
 ('reviewer','dashboard.view'),('reviewer','content.view'),('reviewer','content.view_all'),('reviewer','content.review'),('reviewer','content.publish'),
 ('books_manager','dashboard.view'),('books_manager','content.view'),('books_manager','content.create'),('books_manager','content.edit_all'),('books_manager','content.manage.book'),('books_manager','media.manage'),
 ('audio_manager','dashboard.view'),('audio_manager','content.view'),('audio_manager','content.create'),('audio_manager','content.edit_all'),('audio_manager','content.manage.audio'),('audio_manager','media.manage'),
 ('video_manager','dashboard.view'),('video_manager','content.view'),('video_manager','content.create'),('video_manager','content.edit_all'),('video_manager','content.manage.video'),('video_manager','media.manage')
)
insert into public.admin_role_permissions(role_id,permission_key)
select r.id,g.permission_key from grants g join public.admin_roles r on r.slug=g.slug
on conflict do nothing;

create or replace function athari_private.admin_has_permission(p_permission text)
returns boolean language sql stable security definer set search_path='' as $$
 select case
  when athari_private.is_owner() then true
  when not athari_private.is_admin() then false
  else exists (
   select 1 from public.user_roles ur
   join public.admin_roles ar on ar.id=ur.role_id and ar.active is not false
   join public.admin_role_permissions rp on rp.role_id=ar.id
   where ur.user_id=auth.uid() and ur.active and rp.permission_key=p_permission
  )
 end
$$;

create or replace function athari_private.admin_my_permissions()
returns text[] language sql stable security definer set search_path='' as $$
 select case
  when athari_private.is_owner() then coalesce((select array_agg(permission_key order by permission_key) from public.admin_permissions),'{}'::text[])
  when not athari_private.is_admin() then '{}'::text[]
  else coalesce((
   select array_agg(rp.permission_key order by rp.permission_key)
   from public.user_roles ur
   join public.admin_roles ar on ar.id=ur.role_id and ar.active
   join public.admin_role_permissions rp on rp.role_id=ar.id
   where ur.user_id=auth.uid() and ur.active
  ),'{}'::text[])
 end
$$;

create or replace function athari_private.can_manage_content(p_kind public.content_kind)
returns boolean language sql stable security definer set search_path='' as $$
 select athari_private.admin_has_permission('content.manage.' || p_kind::text)
$$;

create or replace function athari_private.can_edit(who uuid)
returns boolean language sql stable security definer set search_path='' as $$
 select athari_private.is_owner()
   or athari_private.admin_has_permission('content.edit_all')
   or (who=auth.uid() and athari_private.admin_has_permission('content.edit_own'))
$$;

create or replace function athari_private.edit_content(cid uuid)
returns boolean language sql stable security definer set search_path='' as $$
 select exists(select 1 from public.content_items where id=cid and deleted_at is null and athari_private.can_edit(created_by) and athari_private.can_manage_content(kind))
$$;

create or replace function athari_private.read_content(cid uuid)
returns boolean language sql stable security definer set search_path='' as $$
 select exists(select 1 from public.content_items where id=cid and ((status='Published' and deleted_at is null and (published_at is null or published_at<=now())) or (athari_private.can_edit(created_by) and athari_private.can_manage_content(kind)) or athari_private.admin_has_permission('content.review') or athari_private.admin_has_permission('content.view_all')))
$$;

create or replace function athari_private.can_manage_series(who uuid)
returns boolean language sql stable security definer set search_path='' as $$
 select athari_private.is_owner() or (athari_private.admin_has_permission('series.manage') and (athari_private.admin_has_permission('content.edit_all') or who=auth.uid()))
$$;

create or replace function athari_private.read_series(sid uuid)
returns boolean language sql stable security definer set search_path='' as $$
 select exists(select 1 from public.scientific_series where id=sid and ((status='Published' and deleted_at is null) or athari_private.can_manage_series(created_by)))
$$;

create or replace function athari_private.edit_series(sid uuid)
returns boolean language sql stable security definer set search_path='' as $$
 select exists(select 1 from public.scientific_series where id=sid and deleted_at is null and athari_private.can_manage_series(created_by))
$$;

-- Enforce permissions at the database boundary, including direct PostgREST calls.
 drop policy if exists insert_content on public.content_items;
 create policy insert_content on public.content_items for insert to authenticated
 with check ((select athari_private.is_admin()) and (select athari_private.admin_has_permission('content.create')) and (select athari_private.can_manage_content(kind)) and created_by=auth.uid() and deleted_at is null and status='Draft');
 drop policy if exists update_content on public.content_items;
 create policy update_content on public.content_items for update to authenticated
 using (athari_private.can_edit(created_by) and athari_private.can_manage_content(kind) and (deleted_at is null or (select athari_private.is_owner())))
 with check (athari_private.can_edit(created_by) and athari_private.can_manage_content(kind) and (deleted_at is null or (select athari_private.is_owner())));

 drop policy if exists insert_content on public.scientific_series;
 create policy insert_content on public.scientific_series for insert to authenticated
 with check ((select athari_private.is_admin()) and (select athari_private.admin_has_permission('series.manage')) and created_by=auth.uid() and deleted_at is null and status='Draft');
 drop policy if exists update_content on public.scientific_series;
 create policy update_content on public.scientific_series for update to authenticated
 using (athari_private.can_manage_series(created_by) and (deleted_at is null or (select athari_private.is_owner())))
 with check (athari_private.can_manage_series(created_by) and (deleted_at is null or (select athari_private.is_owner())));

 drop policy if exists owner_write on public.categories;
 create policy owner_write on public.categories for all to authenticated
 using ((select athari_private.admin_has_permission('taxonomy.manage')))
 with check ((select athari_private.admin_has_permission('taxonomy.manage')));
 drop policy if exists owner_write on public.tags;
 create policy owner_write on public.tags for all to authenticated
 using ((select athari_private.admin_has_permission('taxonomy.manage')))
 with check ((select athari_private.admin_has_permission('taxonomy.manage')));

drop policy if exists read_content on public.content_items;
create policy read_content on public.content_items for select to anon,authenticated
 using ((status='Published' and deleted_at is null and (published_at is null or published_at<=now()))
   or (athari_private.can_edit(created_by) and athari_private.can_manage_content(kind))
   or (select athari_private.admin_has_permission('content.review'))
   or (select athari_private.admin_has_permission('content.view_all')));

-- Publishing cannot be bypassed by updating status through the REST API.
create or replace function athari_private.guard_publish()
returns trigger language plpgsql set search_path='' as $$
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
   when 'fatwa' then select attachment_id into aid from public.fatwas where content_id=new.id; ok:=found;
  end case;
  if not coalesce(ok,false) then raise exception 'Content details required'; end if;
  if aid is not null and not exists(select 1 from public.media_assets where id=aid and status='Ready') then raise exception 'Media not ready'; end if;
  if new.cover_id is not null and not exists(select 1 from public.media_assets where id=new.cover_id and status='Ready') then raise exception 'Cover not ready'; end if;
  if tg_op='INSERT' then new.published_at=now(); elsif old.status<>'Published' then new.published_at=now(); else new.published_at=old.published_at; end if;
 else new.published_at=null; end if;
 return new;
end $$;

-- Media registration and job retries are also permission-gated at the database boundary.
create or replace function public.register_youtube_asset(p_video_id text) returns uuid
language plpgsql security definer set search_path='' as $$
declare aid uuid;
begin
 if not athari_private.is_admin() or not athari_private.admin_has_permission('media.manage') or auth.uid() is null then raise exception 'Access denied'; end if;
 if p_video_id is null or p_video_id !~ '^[A-Za-z0-9_-]{11}$' then raise exception 'Invalid YouTube ID'; end if;
 insert into public.media_assets(created_by,provider,bucket,object_path,mime_type,size_bytes,status)
 values(auth.uid(),'youtube',auth.uid()::text,p_video_id,'video/youtube',null,'Ready')
 on conflict(provider,bucket,object_path) do nothing returning id into aid;
 if aid is null then select id into aid from public.media_assets where provider='youtube' and bucket=auth.uid()::text and object_path=p_video_id and created_by=auth.uid(); end if;
 if aid is null then raise exception 'Invalid YouTube asset'; end if;
 return aid;
end $$;

create or replace function public.register_direct_asset(p_path text) returns uuid language plpgsql security definer set search_path='' as $$
declare m jsonb; mime text; bytes bigint; aid uuid;
begin
 if not athari_private.is_admin() or not athari_private.admin_has_permission('media.manage') or p_path is null or split_part(p_path,'/',1)<>auth.uid()::text or p_path !~ '^[0-9a-f-]+/[0-9a-f-]+\.(jpg|png|webp|pdf|mp3|m4a|wav|mp4|webm)$' then raise exception 'Access denied'; end if;
 select metadata into m from storage.objects where bucket_id='athari-direct' and name=p_path;
 if not found then raise exception 'File not uploaded'; end if;
 mime:=m->>'mimetype'; bytes:=(m->>'size')::bigint;
 if mime is null or mime not in ('image/jpeg','image/png','image/webp','application/pdf','audio/mpeg','audio/mp4','audio/wav','audio/x-wav','video/mp4','video/webm') or bytes is null or bytes<1 or bytes>50000000 then raise exception 'Invalid file metadata'; end if;
 insert into public.media_assets(created_by,provider,bucket,object_path,mime_type,size_bytes,status) values(auth.uid(),'supabase','athari-direct',p_path,mime,bytes,'Ready') on conflict(provider,bucket,object_path) do nothing returning id into aid;
 if aid is null then select id into aid from public.media_assets where provider='supabase' and bucket='athari-direct' and object_path=p_path and created_by=auth.uid() and status='Ready'; end if;
 if aid is null then raise exception 'Asset unavailable'; end if; return aid;
end $$;

create or replace function public.media_job_status(p_asset uuid,p_retry boolean default false) returns text language plpgsql security definer set search_path='' as $$
declare m public.media_assets%rowtype;
begin
 select * into m from public.media_assets where id=p_asset;
 if not found or not athari_private.is_admin() or not athari_private.admin_has_permission('media.manage') or (m.created_by is distinct from auth.uid() and not athari_private.admin_has_permission('content.edit_all')) then raise exception 'Access denied'; end if;
 if p_retry then
  update public.processing_jobs set status='Queued',attempts=0,error_message=null,lease_token=null,lease_until=null,updated_at=now() where asset_id=m.id and (status='Failed' or (status='Processing' and lease_until<now() and attempts>=3));
  if found then update public.media_assets set status='Queued' where id=m.id and status<>'Ready'; m.status:=case when m.status='Ready' then 'Ready'::public.media_status else 'Queued'::public.media_status end; end if;
 end if;
 return m.status::text;
end $$;
revoke all on function public.register_youtube_asset(text),public.register_direct_asset(text),public.media_job_status(uuid,boolean) from public,anon;
grant execute on function public.register_youtube_asset(text),public.register_direct_asset(text),public.media_job_status(uuid,boolean) to authenticated;

-- Permission-aware content save; the previous editor behaviour is preserved for
-- authorized roles while kind-specific roles cannot write other content types.
create or replace function public.admin_save_content(p_id uuid,p_kind public.content_kind,p_data jsonb,p_detail jsonb,p_publish boolean,p_tags uuid[]) returns uuid language plpgsql security invoker set search_path='' as $$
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
  when 'fatwa' then insert into public.fatwas(content_id,question,answer,source,reference,issued_on,attachment_id) values(cid,p_detail->>'question',p_detail->>'answer',p_detail->>'source',p_detail->>'reference',nullif(p_detail->>'issued_on','')::date,nullif(p_detail->>'attachment_id','')::uuid) on conflict(content_id) do update set question=excluded.question,answer=excluded.answer,source=excluded.source,reference=excluded.reference,issued_on=excluded.issued_on,attachment_id=excluded.attachment_id;
 end case;
 delete from public.content_tags where content_id=cid and not(tag_id=any(coalesce(p_tags,'{}'::uuid[])));
 insert into public.content_tags(content_id,tag_id) select cid,x from unnest(coalesce(p_tags,'{}'::uuid[])) x on conflict do nothing;
 if p_publish then update public.content_items set status='Published' where id=cid; end if;
 return cid;
end $$;
revoke all on function public.admin_save_content(uuid,public.content_kind,jsonb,jsonb,boolean,uuid[]) from public,anon;
grant execute on function public.admin_save_content(uuid,public.content_kind,jsonb,jsonb,boolean,uuid[]) to authenticated;

create or replace function public.admin_set_content_status(p_id uuid,p_status public.content_status) returns void
language plpgsql security definer set search_path='' as $$
declare k public.content_kind;
begin
 if not athari_private.is_admin() then raise exception 'Access denied'; end if;
 select kind into strict k from public.content_items where id=p_id and deleted_at is null;
 if p_status='Published' then
  if not athari_private.admin_has_permission('content.publish') or not (athari_private.can_manage_content(k) or athari_private.admin_has_permission('content.review')) then raise exception 'Access denied'; end if;
 elsif p_status='Pending' then
  if not athari_private.admin_has_permission('content.review') then raise exception 'Access denied'; end if;
 elsif p_status='Archived' then
  if not athari_private.admin_has_permission('content.archive') or not (athari_private.can_manage_content(k) or athari_private.admin_has_permission('content.review')) then raise exception 'Access denied'; end if;
 elsif p_status='Draft' then
  if not athari_private.can_manage_content(k) then raise exception 'Access denied'; end if;
 else raise exception 'Invalid status'; end if;
 update public.content_items set status=p_status where id=p_id;
end $$;

-- Compatibility RPC: legacy "add publisher" now assigns the seeded publisher role.
create or replace function public.admin_publisher(p_email text,p_active boolean) returns void language plpgsql security definer set search_path='' as $$
declare uid uuid; rid uuid;
begin
 if not athari_private.is_owner() then raise exception 'Access denied'; end if;
 select id into strict uid from auth.users where lower(email)=lower(trim(p_email)) and email_confirmed_at is not null;
 if exists(select 1 from public.user_roles where user_id=uid and role='OWNER') then raise exception 'Owner protected'; end if;
 select id into strict rid from public.admin_roles where slug='publisher' and assignable;
 insert into public.user_roles(user_id,role,role_id,active) values(uid,'PUBLISHER',rid,p_active)
 on conflict(user_id) do update set role_id=excluded.role_id,active=excluded.active;
end $$;

create or replace function public.admin_save_role(p_id uuid,p_slug text,p_name text,p_description text,p_permissions text[]) returns uuid language plpgsql security definer set search_path='' as $$
declare rid uuid; v_existing_role public.admin_roles%rowtype; forbidden text[] := array['admins.manage','roles.manage','settings.manage','operations.manage'];
begin
 if not athari_private.is_owner() then raise exception 'Access denied'; end if;
 if length(trim(coalesce(p_name,''))) not between 2 and 100 or length(coalesce(p_description,''))>1000 then raise exception 'Invalid role details'; end if;
 if coalesce(cardinality(p_permissions),0)=0 then raise exception 'Select at least one permission'; end if;
 if exists(select 1 from unnest(p_permissions) x where not exists(select 1 from public.admin_permissions p where p.permission_key=x)) then raise exception 'Unknown permission'; end if;
 if p_permissions && forbidden then raise exception 'Sensitive permissions cannot be delegated'; end if;
 if p_id is null then
  if p_slug !~ '^[a-z][a-z0-9_-]{1,63}$' or p_slug in ('owner','general_manager','content_manager','publisher','reviewer','books_manager','audio_manager','video_manager') then raise exception 'Invalid custom role slug'; end if;
  insert into public.admin_roles(slug,name,description,is_system,assignable,created_by) values(p_slug,trim(p_name),coalesce(p_description,''),false,true,auth.uid()) returning id into rid;
 else
  select * into strict v_existing_role from public.admin_roles where id=p_id for update;
  if v_existing_role.slug='owner' then raise exception 'Owner role is protected'; end if;
  update public.admin_roles set name=trim(p_name),description=coalesce(p_description,''),updated_at=now() where id=p_id;
  rid:=p_id;
 end if;
 delete from public.admin_role_permissions where role_id=rid;
 insert into public.admin_role_permissions(role_id,permission_key) select rid,x from (select distinct unnest(p_permissions) as x) selected_permissions;
 return rid;
end $$;

create or replace function public.admin_assign_role(p_user_id uuid,p_role_id uuid,p_active boolean) returns void language plpgsql security definer set search_path='' as $$
declare target_role public.admin_roles%rowtype;
begin
 if not athari_private.is_owner() then raise exception 'Access denied'; end if;
 select * into strict target_role from public.admin_roles where id=p_role_id and assignable and active and slug<>'owner';
 if not exists(select 1 from auth.users where id=p_user_id and email_confirmed_at is not null) then raise exception 'Confirmed account not found'; end if;
 if exists(select 1 from public.user_roles where user_id=p_user_id and role='OWNER') then raise exception 'Owner protected'; end if;
 insert into public.user_roles(user_id,role,role_id,active) values(p_user_id,'PUBLISHER',p_role_id,p_active)
 on conflict(user_id) do update set role='PUBLISHER',role_id=excluded.role_id,active=excluded.active;
end $$;

create or replace function public.admin_create_invitation(p_email text,p_role_id uuid,p_token_hash text) returns uuid language plpgsql security definer set search_path='' as $$
declare iid uuid; target_role public.admin_roles%rowtype; normalized_email text;
begin
 if not athari_private.is_owner() then raise exception 'Access denied'; end if;
 normalized_email:=lower(trim(p_email));
 if normalized_email !~ '^[^@[:space:]]+@[^@[:space:]]+\.[^@[:space:]]+$' then raise exception 'Invalid email'; end if;
 if p_token_hash !~ '^[a-f0-9]{64}$' then raise exception 'Invalid invitation token'; end if;
 select * into strict target_role from public.admin_roles where id=p_role_id and assignable and active and slug<>'owner';
 update public.admin_invitations set revoked_at=now() where email=normalized_email and accepted_at is null and revoked_at is null;
 insert into public.admin_invitations(email,role_id,token_hash,created_by) values(normalized_email,p_role_id,p_token_hash,auth.uid()) returning id into iid;
 insert into public.audit_logs(actor_id,action,table_name,new_data) values(auth.uid(),'INVITE_CREATED','admin_invitations',jsonb_build_object('email',normalized_email,'role',target_role.slug,'invitation_id',iid));
 return iid;
end $$;

create or replace function public.admin_accept_invitation(p_token_hash text) returns void language plpgsql security definer set search_path='' as $$
declare invitation public.admin_invitations%rowtype; current_email text; existing_role public.admin_role;
begin
 if auth.uid() is null then raise exception 'Sign in required'; end if;
 current_email:=lower(coalesce(auth.jwt()->>'email',''));
 if current_email='' then raise exception 'Verified email required'; end if;
 select * into strict invitation from public.admin_invitations
 where token_hash=p_token_hash and email=current_email and accepted_at is null and revoked_at is null and expires_at>now() for update;
 if not exists(select 1 from public.admin_roles where id=invitation.role_id and active and assignable and slug<>'owner') then raise exception 'Invitation role is no longer active'; end if;
 if not exists(select 1 from auth.users where id=auth.uid() and email_confirmed_at is not null) then raise exception 'Confirmed account required'; end if;
 select role into existing_role from public.user_roles where user_id=auth.uid();
 if existing_role='OWNER' then raise exception 'Owner protected'; end if;
 insert into public.user_roles(user_id,role,role_id,active) values(auth.uid(),'PUBLISHER',invitation.role_id,true)
 on conflict(user_id) do update set role='PUBLISHER',role_id=excluded.role_id,active=true;
 update public.admin_invitations set accepted_at=now(),accepted_by=auth.uid() where id=invitation.id;
 insert into public.audit_logs(actor_id,action,table_name,new_data) values(auth.uid(),'INVITE_ACCEPTED','admin_invitations',jsonb_build_object('invitation_id',invitation.id,'role_id',invitation.role_id));
end $$;

create or replace function public.admin_revoke_invitation(p_id uuid) returns void language plpgsql security definer set search_path='' as $$
declare invitation public.admin_invitations%rowtype;
begin
 if not athari_private.is_owner() then raise exception 'Access denied'; end if;
 update public.admin_invitations set revoked_at=now() where id=p_id and accepted_at is null and revoked_at is null returning * into invitation;
 if not found then raise exception 'Pending invitation not found'; end if;
 insert into public.audit_logs(actor_id,action,table_name,new_data) values(auth.uid(),'INVITE_REVOKED','admin_invitations',jsonb_build_object('invitation_id',invitation.id,'email',invitation.email));
end $$;

create or replace function public.admin_roles_catalog()
returns table(id uuid,slug text,name text,description text,is_system boolean,assignable boolean,permissions text[])
language plpgsql stable security definer set search_path='' as $$
begin
 if not athari_private.is_owner() then raise exception 'Access denied'; end if;
 return query select r.id,r.slug,r.name,r.description,r.is_system,r.assignable,
  coalesce(array_agg(rp.permission_key order by rp.permission_key) filter(where rp.permission_key is not null),'{}'::text[])
 from public.admin_roles r left join public.admin_role_permissions rp on rp.role_id=r.id
 group by r.id order by r.is_system desc,r.name;
end $$;

create or replace function public.admin_permission_catalog()
returns table(permission_key text,label text,group_name text)
language sql stable security definer set search_path='' as $$
 select p.permission_key,p.label,p.group_name from public.admin_permissions p
 where athari_private.is_owner() order by p.group_name,p.label
$$;

create or replace function public.admin_team_accounts()
returns table(id uuid,email text,display_name text,role_slug text,role_name text,active boolean,last_sign_in_at timestamptz,created_at timestamptz)
language plpgsql stable security definer set search_path='' as $$
begin
 if not athari_private.admin_has_permission('admins.manage') then raise exception 'Access denied'; end if;
 return query select u.id,u.email::text,coalesce(p.display_name,''),
  case when ur.role='OWNER' then 'owner' else ar.slug end,
  case when ur.role='OWNER' then 'مالك المنصة' else ar.name end,
  ur.active,u.last_sign_in_at,u.created_at
 from auth.users u left join public.profiles p on p.id=u.id
 left join public.user_roles ur on ur.user_id=u.id
 left join public.admin_roles ar on ar.id=ur.role_id
 where ur.user_id is not null order by u.created_at desc limit 300;
end $$;

create or replace function public.admin_user_accounts()
returns table(id uuid,email text,display_name text,role_name text,active boolean,last_sign_in_at timestamptz,created_at timestamptz)
language plpgsql stable security definer set search_path='' as $$
begin
 if not athari_private.admin_has_permission('users.view') then raise exception 'Access denied'; end if;
 return query select u.id,u.email::text,coalesce(p.display_name,''),coalesce(ar.name,case when ur.role='OWNER' then 'مالك المنصة' else null end),ur.active,u.last_sign_in_at,u.created_at
 from auth.users u left join public.profiles p on p.id=u.id left join public.user_roles ur on ur.user_id=u.id left join public.admin_roles ar on ar.id=ur.role_id
 order by u.created_at desc limit 300;
end $$;

create or replace function public.admin_invitation_list()
returns table(id uuid,email text,role_name text,created_at timestamptz,expires_at timestamptz,accepted_at timestamptz,revoked_at timestamptz)
language plpgsql stable security definer set search_path='' as $$
begin
 if not athari_private.admin_has_permission('admins.manage') then raise exception 'Access denied'; end if;
 return query select i.id,i.email,r.name,i.created_at,i.expires_at,i.accepted_at,i.revoked_at
 from public.admin_invitations i join public.admin_roles r on r.id=i.role_id
 order by i.created_at desc limit 100;
end $$;

create or replace function athari_private.is_assigned_admin_role(p_role_id uuid)
returns boolean language sql stable security definer set search_path='' as $$
 select exists(select 1 from public.user_roles ur where ur.role_id=p_role_id and ur.user_id=auth.uid() and ur.active)
$$;
revoke all on function athari_private.is_assigned_admin_role(uuid) from public;
grant execute on function athari_private.is_assigned_admin_role(uuid) to authenticated;

alter table public.admin_permissions enable row level security;
alter table public.admin_roles enable row level security;
alter table public.admin_role_permissions enable row level security;
alter table public.admin_invitations enable row level security;
revoke all on public.admin_permissions,public.admin_roles,public.admin_role_permissions,public.admin_invitations from public,anon,authenticated;
grant select on public.admin_permissions,public.admin_roles,public.admin_role_permissions to authenticated;
grant select on public.admin_invitations to authenticated;
create policy owner_read_admin_permissions on public.admin_permissions for select to authenticated using ((select athari_private.is_owner()));
create policy owner_read_admin_roles on public.admin_roles for select to authenticated using ((select athari_private.is_owner()));
create policy read_own_assigned_admin_role on public.admin_roles for select to authenticated using ((select athari_private.is_assigned_admin_role(id)));
create policy owner_read_admin_role_permissions on public.admin_role_permissions for select to authenticated using ((select athari_private.is_owner()));
create policy owner_read_admin_invitations on public.admin_invitations for select to authenticated using ((select athari_private.is_owner()));
drop policy if exists owner_audit on public.audit_logs;
create policy permission_audit_read on public.audit_logs for select to authenticated using ((select athari_private.admin_has_permission('audit.view')));

create trigger audit_admin_roles after insert or update or delete on public.admin_roles for each row execute function athari_private.audit_change();
create trigger audit_admin_role_permissions after insert or update or delete on public.admin_role_permissions for each row execute function athari_private.audit_change();

revoke all on function athari_private.admin_has_permission(text),athari_private.admin_my_permissions(),athari_private.can_manage_content(public.content_kind),athari_private.can_manage_series(uuid) from public;
grant execute on function athari_private.admin_has_permission(text),athari_private.admin_my_permissions(),athari_private.can_manage_content(public.content_kind),athari_private.can_manage_series(uuid) to authenticated;
revoke all on function public.admin_save_role(uuid,text,text,text,text[]),public.admin_assign_role(uuid,uuid,boolean),public.admin_create_invitation(text,uuid,text),public.admin_accept_invitation(text),public.admin_revoke_invitation(uuid),public.admin_roles_catalog(),public.admin_permission_catalog(),public.admin_team_accounts(),public.admin_user_accounts(),public.admin_invitation_list(),public.admin_set_content_status(uuid,public.content_status) from public,anon;
grant execute on function public.admin_save_role(uuid,text,text,text,text[]),public.admin_assign_role(uuid,uuid,boolean),public.admin_create_invitation(text,uuid,text),public.admin_accept_invitation(text),public.admin_revoke_invitation(uuid),public.admin_roles_catalog(),public.admin_permission_catalog(),public.admin_team_accounts(),public.admin_user_accounts(),public.admin_invitation_list(),public.admin_set_content_status(uuid,public.content_status) to authenticated;

notify pgrst,'reload schema';
commit;
