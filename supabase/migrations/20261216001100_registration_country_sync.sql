-- Keep the 57 OIC member-country registration choices synchronized with geo_countries.
-- Existing country IDs and all area/locality rows remain untouched.
begin;
insert into public.geo_countries(code,name_ar,phone_code) values
 ('BJ','بنين','+229'),
 ('CI','ساحل العاج','+225'),
 ('CM','الكاميرون','+237'),
 ('GA','الغابون','+241'),
 ('GY','غيانا','+592'),
 ('MZ','موزمبيق','+258')
on conflict(code) do update
 set name_ar=excluded.name_ar,phone_code=excluded.phone_code;
notify pgrst,'reload schema';
commit;
