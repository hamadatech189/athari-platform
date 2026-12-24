-- P2: additive extended member profiles. Safe to apply after existing migrations.
begin;
alter table public.profiles
  add column if not exists first_name text,
  add column if not exists middle_name text,
  add column if not exists last_name text,
  add column if not exists phone text,
  add column if not exists country_code text,
  add column if not exists country_name text,
  add column if not exists administrative_area text,
  add column if not exists locality text,
  add column if not exists birth_date date,
  add column if not exists gender text;
alter table public.profiles
  add constraint profiles_gender_check
  check (gender is null or gender in ('male','female'));
alter table public.profiles
  add constraint profiles_birth_date_check
  check (birth_date is null or birth_date <= current_date);
grant update(first_name,middle_name,last_name,phone,country_code,country_name,administrative_area,locality,birth_date,gender,display_name) on public.profiles to authenticated;
create index if not exists profiles_country_code_idx on public.profiles(country_code);
create index if not exists profiles_admin_area_idx on public.profiles(country_code, administrative_area);
-- Populate extended profile data from verified-signup metadata without requiring a client-side privileged write.
create or replace function athari_private.new_profile() returns trigger
language plpgsql security definer set search_path='' as $$
begin
 insert into public.profiles(
   id, display_name, first_name, middle_name, last_name, phone,
   country_code, country_name, administrative_area, locality, birth_date, gender
 ) values (
   new.id,
   coalesce(new.raw_user_meta_data->>'display_name',''),
   nullif(new.raw_user_meta_data->>'first_name',''),
   nullif(new.raw_user_meta_data->>'middle_name',''),
   nullif(new.raw_user_meta_data->>'last_name',''),
   coalesce(nullif(new.raw_user_meta_data->>'phone',''),''),
   nullif(new.raw_user_meta_data->>'country_code',''),
   nullif(new.raw_user_meta_data->>'country_name',''),
   nullif(new.raw_user_meta_data->>'administrative_area',''),
   nullif(new.raw_user_meta_data->>'locality',''),
   nullif(new.raw_user_meta_data->>'birth_date','')::date,
   nullif(new.raw_user_meta_data->>'gender','')
 ) on conflict (id) do update set
   display_name=excluded.display_name, first_name=excluded.first_name,
   middle_name=excluded.middle_name,last_name=excluded.last_name,phone=excluded.phone,
   country_code=excluded.country_code,country_name=excluded.country_name,
   administrative_area=excluded.administrative_area,locality=excluded.locality,
   birth_date=excluded.birth_date,gender=excluded.gender;
 return new;
end $$;
-- Keep display_name synchronized for existing navigation and legacy consumers.
create or replace function athari_private.sync_profile_display_name()
returns trigger language plpgsql set search_path='' as $$
begin
  if new.first_name is not null then
    new.display_name := trim(concat_ws(' ', new.first_name, new.middle_name, new.last_name));
  end if;
  return new;
end $$;
drop trigger if exists sync_profile_display_name on public.profiles;
create trigger sync_profile_display_name before insert or update of first_name,middle_name,last_name
on public.profiles for each row execute function athari_private.sync_profile_display_name();
commit;
