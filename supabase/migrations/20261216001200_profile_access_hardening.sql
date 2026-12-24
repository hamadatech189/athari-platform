-- Stage 1: keep social sign-in usable with incomplete/untrusted provider metadata.
-- Additive function replacements; existing profile records are not changed.
begin;
create or replace function athari_private.new_profile() returns trigger
language plpgsql security definer set search_path='' as $$
declare
 m jsonb:=coalesce(new.raw_user_meta_data,'{}'::jsonb);
 dob date;
 p text:=btrim(coalesce(m->>'phone',''));
 cc text:=upper(btrim(coalesce(m->>'country_code','')));
 cn text;
 g text:=m->>'gender';
begin
 -- A malformed or future date must never abort insertion into auth.users.
 if coalesce(m->>'birth_date','') ~ '^[0-9]{4}-[0-9]{2}-[0-9]{2}$' then
  begin
   dob:=(m->>'birth_date')::date;
   if dob>=current_date or to_char(dob,'YYYY-MM-DD')<>m->>'birth_date' then dob:=null; end if;
  exception when datetime_field_overflow or invalid_datetime_format then dob:=null;
  end;
 end if;
 select name_ar into cn from public.geo_countries where code=cc and active;
 if not found then cc:=null; end if;
 insert into public.profiles(id,display_name,first_name,middle_name,last_name,phone,country,country_code,country_name,administrative_area,locality,birth_date,gender)
 values(
  new.id,left(btrim(coalesce(m->>'display_name',m->>'full_name',m->>'name','')),120),
  nullif(left(btrim(coalesce(m->>'first_name','')),60),''),
  nullif(left(btrim(coalesce(m->>'middle_name','')),60),''),
  nullif(left(btrim(coalesce(m->>'last_name','')),60),''),
  case when p ~ '^[+]?[0-9]{7,15}$' then p else '' end,
  left(coalesce(cn,''),80),cc,cn,
  nullif(left(btrim(coalesce(m->>'administrative_area','')),100),''),
  nullif(left(btrim(coalesce(m->>'locality','')),100),''),
  dob,case when g in ('male','female') then g else null end
 ) on conflict(id) do nothing;
 return new;
end $$;

create or replace function athari_private.sync_profile_display_name()
returns trigger language plpgsql set search_path='' as $$
begin
 if new.first_name is not null then
  new.display_name:=left(btrim(concat_ws(' ',new.first_name,new.middle_name,new.last_name)),120);
 end if;
 if new.country_name is not null then new.country:=left(new.country_name,80); end if;
 return new;
end $$;
drop trigger if exists sync_profile_display_name on public.profiles;
create trigger sync_profile_display_name before insert or update of first_name,middle_name,last_name,country_name
on public.profiles for each row execute function athari_private.sync_profile_display_name();

-- A normal member must complete the required fields. Existing administrators
-- working in the separate MFA-protected dashboard keep their existing access.
create or replace function athari_private.member_profile_complete()
returns boolean language sql stable security definer set search_path='' as $$
 select exists(
  select 1 from public.profiles p join public.geo_countries c
   on c.code=p.country_code and c.name_ar=p.country_name and c.active
  where p.id=auth.uid()
   and length(btrim(p.first_name)) between 2 and 60
   and length(btrim(p.middle_name)) between 2 and 60
   and length(btrim(p.last_name)) between 2 and 60
   and p.phone ~ '^[+]?[0-9]{7,15}$'
   and length(btrim(p.administrative_area)) between 2 and 100
   and length(btrim(p.locality)) between 2 and 100
   and p.birth_date<current_date and p.gender in ('male','female')
 )
$$;
revoke all on function athari_private.member_profile_complete() from public,anon;
grant execute on function athari_private.member_profile_complete() to authenticated;
create or replace function athari_private.member_archive_access()
returns boolean language sql stable security definer set search_path='' as $$
 select auth.uid() is not null and (athari_private.member_profile_complete() or athari_private.is_admin())
$$;
revoke all on function athari_private.member_archive_access() from public;
grant execute on function athari_private.member_archive_access() to anon,authenticated;

-- Restrictive SELECT policies prevent pre-completion direct API access too,
-- while existing permissive publication and administrative rules remain in force.
create policy complete_member_archive on public.content_items as restrictive for select to authenticated
 using ((select athari_private.member_archive_access()));
create policy complete_member_series on public.scientific_series as restrictive for select to authenticated
 using ((select athari_private.member_archive_access()));
create or replace function athari_private.read_content(cid uuid) returns boolean
language sql stable security definer set search_path='' as $$
 select athari_private.member_archive_access() and exists(
  select 1 from public.content_items c where c.id=cid and
   ((c.status='Published' and c.deleted_at is null and (c.published_at is null or c.published_at<=now()))
    or athari_private.can_edit(c.created_by))
 )
$$;
create or replace function athari_private.read_series(sid uuid) returns boolean
language sql stable security definer set search_path='' as $$
 select athari_private.member_archive_access() and exists(
  select 1 from public.scientific_series s where s.id=sid and
   ((s.status='Published' and s.deleted_at is null) or athari_private.can_edit(s.created_by))
 )
$$;
create or replace function athari_private.visible_content(cid uuid) returns boolean
language sql stable security definer set search_path='' as $$
 select athari_private.member_archive_access() and exists(
  select 1 from public.content_items c where c.id=cid and c.status='Published'
  and c.deleted_at is null and (c.published_at is null or c.published_at<=now())
 )
$$;
revoke select on public.content_views from anon;
notify pgrst,'reload schema';
commit;
