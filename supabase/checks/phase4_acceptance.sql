-- Run as postgres in SQL Editor. Temporary technical fixtures; all changes rolled back.
begin;
insert into auth.users(id,email) values ('f4000000-0000-4000-8000-000000000001','phase4-fixture@example.invalid');
insert into public.content_items(id,kind,title,slug,created_by) values
('f4000000-0000-4000-8000-000000000011','fatwa','إختبار أرشيف مؤقت','phase4-public-fixture','f4000000-0000-4000-8000-000000000001'),
('f4000000-0000-4000-8000-000000000012','fatwa','إختبار أرشيف مؤقت','phase4-draft-fixture','f4000000-0000-4000-8000-000000000001');
insert into public.fatwas(content_id,question,answer,source) values ('f4000000-0000-4000-8000-000000000011','اختبار تقني فقط','بيانات مؤقتة لا تمثل فتوى','اختبار تقني');
update public.content_items set status='Published' where slug='phase4-public-fixture';
set local role anon;
select set_config('request.jwt.claims','{"role":"anon"}',true);
select set_config('request.jwt.claim.sub','',true);
do $$ begin
 if not exists(select 1 from public.archive_search('اختبار ارشيف','fatwa',null,false,0,50) where slug='phase4-public-fixture') then raise exception 'Arabic search or publication failed'; end if;
 if exists(select 1 from public.archive_search('اختبار ارشيف','fatwa',null,false,0,50) where slug='phase4-draft-fixture') then raise exception 'Draft leaked'; end if;
 if exists(select 1 from public.archive_asset('f4000000-0000-4000-8000-000000000099')) then raise exception 'Unexpected media'; end if;
end $$;
reset role;
update public.content_items set status='Archived' where slug='phase4-public-fixture';
set local role anon;
do $$ begin
 if exists(select 1 from public.archive_search('اختبار ارشيف','fatwa',null,false,0,50) where slug='phase4-public-fixture') then raise exception 'Archived item leaked'; end if;
end $$;
reset role;
rollback;
select 'PHASE_4_ARCHIVE_CHECKS_PASSED' as result;
