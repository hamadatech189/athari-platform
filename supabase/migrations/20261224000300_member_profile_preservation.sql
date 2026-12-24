-- Support new registration fields while retaining existing user profiles.
begin;
alter table public.profiles
 add column if not exists first_name text,
 add column if not exists middle_name text,
 add column if not exists last_name text,
 add column if not exists country_code text,
 add column if not exists country_name text,
 add column if not exists administrative_area text,
 add column if not exists locality text,
 add column if not exists birth_date date,
 add column if not exists gender text;
create index if not exists profiles_country_code_idx on public.profiles(country_code);
create index if not exists profiles_admin_area_idx on public.profiles(country_code,administrative_area);
grant update(first_name,middle_name,last_name,phone,country_code,country_name,administrative_area,locality,birth_date,gender,display_name)
 on public.profiles to authenticated;

-- This is profile data, NOT permission data. Never authorize with user_metadata.
create or replace function athari_private.new_profile()
returns trigger language plpgsql security definer set search_path='' as $$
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
  country_code,country_name,administrative_area,locality,birth_date,gender
 ) values (
  new.id,n,case when p ~ '^\+?[0-9]{7,15}$' then p else '' end,c,
  left(nullif(btrim(meta->>'first_name'),''),100),
  left(nullif(btrim(meta->>'middle_name'),''),100),
  left(nullif(btrim(meta->>'last_name'),''),100),
  case when meta->>'country_code' ~ '^[A-Z]{2}$' then meta->>'country_code' else null end,
  nullif(c,''),left(nullif(btrim(meta->>'administrative_area'),''),100),
  left(nullif(btrim(meta->>'locality'),''),100),bd,gen
 ) on conflict(id) do nothing;
 return new;
end $$;
notify pgrst,'reload schema';
commit;
