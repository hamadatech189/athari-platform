-- Individual staff permission overrides. Owner remains immutable and retains all access.
begin;
create table if not exists public.admin_user_permission_overrides (
 user_id uuid not null references public.user_roles(user_id) on delete cascade,
 permission_key text not null references public.admin_permissions(permission_key) on delete cascade,
 enabled boolean not null,
 changed_by uuid references public.profiles(id) on delete set null,
 changed_at timestamptz not null default now(),
 primary key(user_id,permission_key)
);
alter table public.admin_user_permission_overrides enable row level security;
revoke all on public.admin_user_permission_overrides from public,anon,authenticated;
grant select on public.admin_user_permission_overrides to authenticated;
drop policy if exists user_permission_overrides_read on public.admin_user_permission_overrides;
create policy user_permission_overrides_read on public.admin_user_permission_overrides
 for select to authenticated using(user_id=(select auth.uid()) or (select athari_private.is_owner()));

-- Database RLS, API authorization, and server-side UI use the same effective grants.
create or replace function athari_private.admin_has_permission(p_permission text)
returns boolean language sql stable security definer set search_path='' as $$
 select case
  when athari_private.is_owner() then true
  when not athari_private.is_admin() then false
  else coalesce(
   (select ov.enabled from public.admin_user_permission_overrides ov
    where ov.user_id=(select auth.uid()) and ov.permission_key=p_permission),
   exists(
    select 1 from public.user_roles ur
    join public.admin_roles ar on ar.id=ur.role_id and ar.active is true
    join public.admin_role_permissions rp on rp.role_id=ar.id
    where ur.user_id=(select auth.uid()) and ur.active and rp.permission_key=p_permission
   )
  )
 end
$$;
revoke all on function athari_private.admin_has_permission(text) from public,anon,authenticated;
-- Public content RLS evaluates this private helper even for anonymous readers.
-- Anonymous calls always return false; the helper is not in an exposed API schema.
grant execute on function athari_private.admin_has_permission(text) to authenticated,anon;

create or replace function public.admin_my_permissions()
returns text[] language sql stable security definer set search_path='' as $$
 select case
  when ur.role::text='OWNER' then array['*']::text[]
  else coalesce((
   select array_agg(p.permission_key order by p.permission_key)
   from public.admin_permissions p
   where coalesce(
    (select ov.enabled from public.admin_user_permission_overrides ov
     where ov.user_id=ur.user_id and ov.permission_key=p.permission_key),
    exists(
     select 1 from public.admin_role_permissions rp
     join public.admin_roles ar on ar.id=rp.role_id and ar.active is true
     where rp.role_id=ur.role_id and rp.permission_key=p.permission_key
    )
   )
  ),array[]::text[])
 end
 from public.user_roles ur
 where ur.user_id=(select auth.uid()) and ur.active
  and ur.role::text in ('OWNER','PUBLISHER')
 limit 1
$$;
revoke all on function public.admin_my_permissions() from public,anon;
grant execute on function public.admin_my_permissions() to authenticated;

create or replace function public.admin_set_user_permission_override(
 p_user_id uuid,p_permission_key text,p_mode text
) returns void language plpgsql security definer set search_path='' as $$
declare target_role text;
begin
 if not athari_private.is_owner() or coalesce(auth.jwt()->>'aal','')<>'aal2'
 then raise exception 'Owner MFA required' using errcode='42501'; end if;
 select role::text into target_role from public.user_roles where user_id=p_user_id for update;
 if target_role is null or target_role<>'PUBLISHER'
 then raise exception 'Cannot modify owner or non-staff account' using errcode='42501'; end if;
 if p_permission_key in ('admins.manage','roles.manage','operations.manage','settings.manage')
 then raise exception 'Reserved owner permissions cannot be overridden' using errcode='42501'; end if;
 if not exists(select 1 from public.admin_permissions where permission_key=p_permission_key)
 then raise exception 'Unknown permission' using errcode='22023'; end if;
 if p_mode not in ('inherit','allow','deny') or p_mode is null
 then raise exception 'Invalid permission mode' using errcode='22023'; end if;
 if p_mode='inherit' then
  delete from public.admin_user_permission_overrides
   where user_id=p_user_id and permission_key=p_permission_key;
 else
  insert into public.admin_user_permission_overrides
   (user_id,permission_key,enabled,changed_by,changed_at)
  values(p_user_id,p_permission_key,p_mode='allow',auth.uid(),now())
  on conflict(user_id,permission_key) do update
   set enabled=excluded.enabled,changed_by=excluded.changed_by,changed_at=excluded.changed_at;
 end if;
 insert into public.audit_logs(actor_id,action,table_name,new_data)
 values(auth.uid(),'UPDATE_STAFF_PERMISSION','admin_user_permission_overrides',
  jsonb_build_object('user_id',p_user_id,'permission',p_permission_key,'mode',p_mode));
end $$;
revoke all on function public.admin_set_user_permission_override(uuid,text,text) from public,anon,authenticated;
grant execute on function public.admin_set_user_permission_override(uuid,text,text) to authenticated;
notify pgrst,'reload schema';
commit;
