-- Read-only acceptance checks for Phase 9 RBAC. Safe to run after the migration.
do $$
declare
  missing text[] := '{}';
  publisher_count bigint;
  unmapped_count bigint;
  role_count bigint;
  owner_count bigint;
begin
  if to_regclass('public.admin_permissions') is null then missing := array_append(missing,'admin_permissions'); end if;
  if to_regclass('public.admin_roles') is null then missing := array_append(missing,'admin_roles'); end if;
  if to_regclass('public.admin_role_permissions') is null then missing := array_append(missing,'admin_role_permissions'); end if;
  if to_regclass('public.admin_invitations') is null then missing := array_append(missing,'admin_invitations'); end if;
  if not exists(select 1 from information_schema.columns where table_schema='public' and table_name='user_roles' and column_name='role_id') then missing := array_append(missing,'user_roles.role_id'); end if;
  if to_regprocedure('public.admin_assign_role(uuid,uuid,boolean)') is null then missing := array_append(missing,'admin_assign_role'); end if;
  if to_regprocedure('public.admin_create_invitation(text,uuid,text)') is null then missing := array_append(missing,'admin_create_invitation'); end if;
  if to_regprocedure('public.admin_accept_invitation(text)') is null then missing := array_append(missing,'admin_accept_invitation'); end if;
  if to_regprocedure('public.admin_save_role(uuid,text,text,text,text[])') is null then missing := array_append(missing,'admin_save_role'); end if;
  if to_regprocedure('public.admin_set_content_status(uuid,public.content_status)') is null then missing := array_append(missing,'admin_set_content_status'); end if;
  if cardinality(missing)>0 then raise exception 'Missing RBAC objects: %',array_to_string(missing,', '); end if;

  select count(*) into role_count from public.admin_roles where slug in ('owner','general_manager','content_manager','publisher','reviewer','books_manager','audio_manager','video_manager');
  if role_count<>8 then raise exception 'Expected 8 built-in role records; found %',role_count; end if;

  select count(*) into publisher_count from public.user_roles where role='PUBLISHER';
  select count(*) into unmapped_count from public.user_roles where role='PUBLISHER' and role_id is null;
  if unmapped_count<>0 then raise exception 'Found % legacy publisher assignments without role mapping (of %)',unmapped_count,publisher_count; end if;

  select count(*) into owner_count from public.user_roles where role='OWNER';
  if owner_count<>1 then raise exception 'Expected exactly one owner assignment; found %',owner_count; end if;
  if exists(select 1 from public.user_roles where role='OWNER' and role_id is not null) then raise exception 'Owner must not be assignable through role_id'; end if;
  if exists(select 1 from public.admin_roles where slug='owner' and assignable) then raise exception 'Owner role must not be assignable'; end if;
  if exists(select 1 from public.admin_role_permissions rp join public.admin_roles r on r.id=rp.role_id where r.slug='publisher' and rp.permission_key in ('admins.manage','roles.manage','settings.manage','operations.manage')) then raise exception 'Publisher has an unexpected sensitive permission'; end if;

  raise notice 'PHASE_9_RBAC_CHECKS_PASSED';
end $$;
