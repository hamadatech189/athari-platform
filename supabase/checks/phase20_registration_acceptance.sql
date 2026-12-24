-- Read-only acceptance checks for Stage 1 registration/account data.
-- Run only after applying migrations through 20261216001100 in DEVELOPMENT.
do $$
declare
 country_count integer;
 missing text[];
 required_columns text[] := array[
  'first_name','middle_name','last_name','phone','country_code','country_name',
  'administrative_area','locality','birth_date','gender'
 ];
 col text;
begin
 if to_regclass('public.geo_countries') is null then
  raise exception 'STAGE1_MISSING_TABLE: geo_countries';
 end if;
 select count(*) into country_count from public.geo_countries where active;
 if country_count<>57 then
  raise exception 'STAGE1_COUNTRY_COUNT: expected 57 active countries, found %',country_count;
 end if;
 select array_agg(x) into missing from unnest(required_columns) x
 where not exists(
  select 1 from information_schema.columns c
  where c.table_schema='public' and c.table_name='profiles' and c.column_name=x
 );
 if missing is not null then
  raise exception 'STAGE1_MISSING_PROFILE_COLUMNS: %',array_to_string(missing,',');
 end if;
 if to_regclass('public.geo_admin_areas') is null or to_regclass('public.geo_localities') is null then
  raise exception 'STAGE1_MISSING_GEOGRAPHY_TABLES';
 end if;
 if not exists(select 1 from pg_policies where schemaname='public' and tablename='geo_countries' and policyname='geo_countries_read') then
  raise exception 'STAGE1_MISSING_POLICY: geo_countries_read';
 end if;
 if not exists(select 1 from pg_policies where schemaname='public' and tablename='geo_admin_areas' and policyname='geo_admin_areas_read') then
  raise exception 'STAGE1_MISSING_POLICY: geo_admin_areas_read';
 end if;
 if not exists(select 1 from pg_policies where schemaname='public' and tablename='geo_localities' and policyname='geo_localities_read') then
  raise exception 'STAGE1_MISSING_POLICY: geo_localities_read';
 end if;
 raise notice 'STAGE1_BASE_ACCEPTANCE_OK: 57 country rows, profile fields and geography policies exist.';
end $$;
