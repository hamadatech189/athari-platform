-- Read-only coverage gate; expected to report failures until the reviewed dataset is loaded.
select c.code,c.name_ar,
 count(distinct a.id) as areas,
 count(distinct l.id) as localities,
 count(distinct a.id) filter (where l.id is null) as areas_without_localities
from public.geo_countries c
left join public.geo_admin_areas a on a.country_code=c.code
left join public.geo_localities l on l.admin_area_id=a.id
where c.active group by c.code,c.name_ar order by c.code;

do $$
declare missing text;
begin
 select string_agg(c.code::text,', ' order by c.code) into missing
  from public.geo_countries c
  where c.active and not exists(
   select 1 from public.geo_admin_areas a join public.geo_localities l on l.admin_area_id=a.id
   where a.country_code=c.code
  );
 if missing is not null then raise exception 'Incomplete geographic coverage: %',missing; end if;
end $$;
