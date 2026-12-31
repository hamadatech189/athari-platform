-- Apply only after a verified production backup and isolated acceptance.
-- No data removal, changes to existing user records, or alteration of existing RLS grants.
begin;

-- Administrators must have an active assignment, MFA, an active mapped role,
-- and no outstanding initial-password change. The pre-MFA own-assignment and
-- own-staff-record policies are intentionally unaffected.
create or replace function athari_private.admin_role()
returns public.admin_role language sql stable security definer set search_path='' as $$
 select ur.role from public.user_roles ur
 join public.profiles p on p.id=ur.user_id
 where ur.user_id=(select auth.uid()) and ur.active
  and coalesce(auth.jwt()->>'aal','')='aal2'
  and not p.account_suspended
  and not exists (select 1 from public.admin_staff_accounts s where s.user_id=ur.user_id and s.must_change_password)
  and (ur.role='OWNER' or exists(select 1 from public.admin_roles r where r.id=ur.role_id and r.active and r.slug<>'owner'))
$$;
revoke all on function athari_private.admin_role() from public,anon,authenticated;
grant execute on function athari_private.admin_role() to anon,authenticated;

-- Even an existing malformed custom role or override cannot grant reserved
-- owner controls. Keep the existing effective role/override model.
create or replace function athari_private.admin_has_permission(p_permission text)
returns boolean language sql stable security definer set search_path='' as $$
 select case
 when athari_private.is_owner() then true
 when not athari_private.is_admin() or p_permission in ('admins.manage','roles.manage','settings.manage','operations.manage') then false
 else coalesce(
  (select ov.enabled from public.admin_user_permission_overrides ov where ov.user_id=(select auth.uid()) and ov.permission_key=p_permission),
  exists(select 1 from public.user_roles ur join public.admin_roles ar on ar.id=ur.role_id and ar.active
   join public.admin_role_permissions rp on rp.role_id=ar.id
   where ur.user_id=(select auth.uid()) and ur.active and rp.permission_key=p_permission)
 ) end
$$;
revoke all on function athari_private.admin_has_permission(text) from public,anon,authenticated;
grant execute on function athari_private.admin_has_permission(text) to anon,authenticated;

-- Always return an array, including before MFA/password rotation: the login
-- flow can progress, but no effective permissions are exposed prematurely.
create or replace function public.admin_my_permissions()
returns text[] language sql stable security definer set search_path='' as $$
 select case when athari_private.is_owner() then array['*']::text[]
 when not athari_private.is_admin() then array[]::text[]
 else coalesce((select array_agg(p.permission_key order by p.permission_key)
 from public.admin_permissions p where athari_private.admin_has_permission(p.permission_key)),array[]::text[]) end
$$;
revoke all on function public.admin_my_permissions() from public,anon,authenticated;
grant execute on function public.admin_my_permissions() to authenticated;

-- Direct grants retain the current role API. Lock the member row so it cannot
-- race with account suspension. Never grant access to an unconfirmed/banned
-- member or modify the owner; existing role audit trigger records the write.
create or replace function public.admin_assign_role(p_user_id uuid,p_role_id uuid,p_active boolean)
returns void language plpgsql security definer set search_path='' as $$
declare target_role public.admin_roles%rowtype; member_suspended boolean; target_assignment public.admin_role;
begin
 if not athari_private.is_owner() then raise exception 'Access denied' using errcode='42501'; end if;
 if p_active is null or p_user_id is null or p_role_id is null then raise exception 'Invalid fields' using errcode='22023'; end if;
 select account_suspended into member_suspended from public.profiles where id=p_user_id for update;
 if not found then raise exception 'Confirmed account not found'; end if;
 select role into target_assignment from public.user_roles where user_id=p_user_id for update;
 if target_assignment='OWNER' then raise exception 'Owner protected' using errcode='42501'; end if;
 select * into strict target_role from public.admin_roles where id=p_role_id and assignable and active and slug<>'owner';
 if not exists(select 1 from auth.users where id=p_user_id and email_confirmed_at is not null) then raise exception 'Confirmed account not found'; end if;
 if p_active and (member_suspended or exists(select 1 from auth.users where id=p_user_id and banned_until>now())) then raise exception 'Account suspended'; end if;
 if not p_active and target_assignment is null then raise exception 'No role to disable'; end if;
 insert into public.user_roles(user_id,role,role_id,active) values(p_user_id,'PUBLISHER',p_role_id,p_active)
 on conflict(user_id) do update set role='PUBLISHER',role_id=excluded.role_id,active=excluded.active;
end $$;
revoke all on function public.admin_assign_role(uuid,uuid,boolean) from public,anon,authenticated;
grant execute on function public.admin_assign_role(uuid,uuid,boolean) to authenticated;

-- Server-side search and bounded pagination replace the UI's truncated
-- 300-record client-side search. Existing RPC remains for legacy reports.
create or replace function public.admin_user_directory(p_query text default '',p_page integer default 1,p_size integer default 40,p_user uuid default null)
returns table(id uuid,email text,display_name text,role_name text,role_slug text,role_id uuid,active boolean,account_suspended boolean,confirmed boolean,last_sign_in_at timestamptz,created_at timestamptz)
language plpgsql stable security definer set search_path='' as $$
declare q text:=lower(left(btrim(coalesce(p_query,'')),120)); pg integer:=greatest(1,least(10000,coalesce(p_page,1))); sz integer:=greatest(1,least(100,coalesce(p_size,40)));
begin
 if not athari_private.admin_has_permission('users.view') then raise exception 'Access denied' using errcode='42501';end if;
 return query select u.id,coalesce(u.email::text,''),coalesce(p.display_name,''),
 case when ur.role='OWNER' then 'مالك المنصة' else ar.name end,
 case when ur.role='OWNER' then 'owner' else ar.slug end,ur.role_id,ur.active,
 (coalesce(p.account_suspended,false) or coalesce(u.banned_until>now(),false)),u.email_confirmed_at is not null,u.last_sign_in_at,u.created_at
 from auth.users u left join public.profiles p on p.id=u.id
 left join public.user_roles ur on ur.user_id=u.id left join public.admin_roles ar on ar.id=ur.role_id
 where (p_user is null or u.id=p_user)
 and (q='' or strpos(lower(coalesce(p.display_name,'')),q)>0 or strpos(lower(coalesce(u.email::text,'')),q)>0 or strpos(u.id::text,q)>0)
 order by u.created_at desc,u.id desc
 offset case when p_user is null then (pg-1)*sz else 0 end
 limit case when p_user is null then sz+1 else 1 end;
end $$;
revoke all on function public.admin_user_directory(text,integer,integer,uuid) from public,anon,authenticated;
grant execute on function public.admin_user_directory(text,integer,integer,uuid) to authenticated;
notify pgrst,'reload schema';
commit;
