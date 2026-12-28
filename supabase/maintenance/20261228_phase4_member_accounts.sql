-- Stage 4: new member consent, profile avatars, and server-side registration controls.
alter table public.profiles add column privacy_required boolean not null default false;
alter table public.profiles alter column privacy_required set default true;
alter table public.profiles add column privacy_accepted_at timestamptz;
alter table public.profiles add column avatar_path text check(avatar_path is null or avatar_path=id::text||'/avatar');
grant update(avatar_path) on public.profiles to authenticated;
create function public.accept_member_privacy() returns void
language sql security definer set search_path='' as $$
update public.profiles set privacy_accepted_at=coalesce(privacy_accepted_at,now()) where id=(select auth.uid())
$$;
revoke all on function public.accept_member_privacy() from public,anon,authenticated;
grant execute on function public.accept_member_privacy() to authenticated;

insert into storage.buckets(id,name,public,file_size_limit,allowed_mime_types)
values('athari-avatars','athari-avatars',false,2097152,array['image/jpeg','image/png','image/webp'])
on conflict(id) do nothing;
create policy member_avatar_read on storage.objects for select to authenticated
using(bucket_id='athari-avatars' and name=(select auth.uid())::text||'/avatar');
create policy member_avatar_insert on storage.objects for insert to authenticated
with check(bucket_id='athari-avatars' and name=(select auth.uid())::text||'/avatar');
create policy member_avatar_update on storage.objects for update to authenticated
using(bucket_id='athari-avatars' and name=(select auth.uid())::text||'/avatar')
with check(bucket_id='athari-avatars' and name=(select auth.uid())::text||'/avatar');

create function athari_private.guard_member_signup() returns trigger
language plpgsql security definer set search_path='' as $$
declare settings jsonb; provider text; trusted_staff boolean;
begin
 select value into settings from public.site_settings where key='registration_settings';
 provider:=coalesce(new.raw_app_meta_data->>'provider','email');
 trusted_staff:=coalesce(new.raw_app_meta_data->>'athari_staff_provisioned','false')='true'
  and lower(coalesce(new.email,'')) like '%@staff.imam-alathri.cc';
 if trusted_staff then return new; end if;
 if lower(coalesce(new.email,'')) like '%@staff.imam-alathri.cc' then raise exception 'Reserved staff domain'; end if;
 if settings->>'enabled'='false' then raise exception 'Member registration is closed'; end if;
 if provider in ('google','facebook') and settings->>'allow_social'='false' then raise exception 'Social registration is closed'; end if;
 return new;
end
$$;
revoke all on function athari_private.guard_member_signup() from public,anon,authenticated;
create trigger athari_guard_signup before insert on auth.users for each row execute function athari_private.guard_member_signup();

CREATE OR REPLACE FUNCTION athari_private.new_profile()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare
 meta jsonb:=coalesce(new.raw_user_meta_data,'{}'::jsonb);
 n text;
 p text;
 c text;
 bd date;
 gen text;
begin
 n:=left(btrim(coalesce(nullif(meta->>'display_name',''),nullif(meta->>'full_name',''),nullif(meta->>'name',''),'')),120);
 p:=coalesce(meta->>'phone','');
 c:=left(btrim(coalesce(nullif(meta->>'country_name',''),nullif(meta->>'country',''),'')),80);
 gen:=nullif(meta->>'gender','');
 if gen not in ('male','female') then gen:=null; end if;
 if nullif(meta->>'birth_date','') is not null
  and pg_catalog.pg_input_is_valid(meta->>'birth_date','date')
  and (meta->>'birth_date')::date < current_date then
  bd:=(meta->>'birth_date')::date;
 end if;
 insert into public.profiles(
  id,display_name,phone,country,first_name,middle_name,last_name,
  country_code,country_name,administrative_area,locality,birth_date,gender,privacy_required,privacy_accepted_at
 ) values (
  new.id,n,case when p ~ '^\+?[0-9]{7,15}$' then p else '' end,c,
  left(nullif(btrim(meta->>'first_name'),''),100),
  left(nullif(btrim(meta->>'middle_name'),''),100),
  left(nullif(btrim(meta->>'last_name'),''),100),
  case when meta->>'country_code' ~ '^[A-Z]{2}$' then meta->>'country_code' else null end,
  nullif(c,''),left(nullif(btrim(meta->>'administrative_area'),''),100),
  left(nullif(btrim(meta->>'locality'),''),100),bd,gen,
  coalesce(new.raw_app_meta_data->>'athari_staff_provisioned','false')<>'true',
  case when meta->>'privacy_consent'='true' then now() else null end
 ) on conflict(id) do nothing;
 return new;
end $function$;
