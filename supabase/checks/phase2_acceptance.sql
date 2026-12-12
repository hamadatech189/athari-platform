-- Run only on the DEVELOPMENT database as postgres, after migration.
-- All fixtures and changes are rolled back. No real users are required.
begin;
do $$
declare n int;
begin
 select count(*) into n from pg_class c join pg_namespace s on s.oid=c.relnamespace where s.nspname='public' and c.relrowsecurity and c.relname=any(array['profiles','user_roles','categories','tags','media_assets','content_items','scientific_series','series_episodes','episode_content','content_tags','audio_lessons','video_lessons','books','transcripts','daawa_clips','fatwas','site_settings','content_views','favorites','processing_jobs','audit_logs']);
 if n<>21 then raise exception 'Expected 21 RLS tables, got %',n; end if;
 if exists(select 1 from public.user_roles where role='OWNER') then raise exception 'Run before bootstrapping a real owner, in development only'; end if;
end $$;
insert into auth.users(id,email) values ('f2000000-0000-4000-8000-000000000001','phase2-owner@example.invalid'),('f2000000-0000-4000-8000-000000000002','phase2-publisher@example.invalid'),('f2000000-0000-4000-8000-000000000003','phase2-user@example.invalid');
insert into public.user_roles(user_id,role) values ('f2000000-0000-4000-8000-000000000001','OWNER'),('f2000000-0000-4000-8000-000000000002','PUBLISHER');
insert into public.content_items(id,kind,title,slug,created_by) values ('f2000000-0000-4000-8000-000000000011','fatwa','اختبار مؤقت','phase2-test-owner','f2000000-0000-4000-8000-000000000001');
set local role authenticated;
select set_config('request.jwt.claims','{"sub":"f2000000-0000-4000-8000-000000000002","role":"authenticated","aal":"aal2"}',true);
select set_config('request.jwt.claim.sub','f2000000-0000-4000-8000-000000000002',true);
do $$
begin
 if not athari_private.is_admin() or athari_private.is_owner() then raise exception 'Publisher role mismatch'; end if;
 if exists(select 1 from public.content_items where slug='phase2-test-owner') then raise exception 'Publisher sees another draft'; end if;
 begin update public.user_roles set role='OWNER' where user_id=auth.uid(); raise exception 'Role escalation allowed'; exception when insufficient_privilege then null; end;
 begin insert into public.site_settings(key,value) values('phase2-test','true'); raise exception 'Publisher settings write allowed'; exception when insufficient_privilege then null; end;
 begin delete from public.user_roles where role='OWNER'; raise exception 'Owner deletion allowed'; exception when insufficient_privilege then null; end;
 if exists(select 1 from public.audit_logs) then raise exception 'Publisher audit access'; end if;
end $$;
insert into public.content_items(id,kind,title,slug) values('f2000000-0000-4000-8000-000000000012','fatwa','اختبار مؤقت','phase2-test-publisher');
do $$ begin
 begin
  update public.content_items set status='Published' where slug='phase2-test-publisher';
  raise exception 'Missing details publish allowed';
 exception when raise_exception then if sqlerrm<>'Content details required' then raise; end if; end;
end $$;
insert into public.fatwas(content_id,question,answer,source) values('f2000000-0000-4000-8000-000000000012','بيانات اختبار','بيانات اختبار','اختبار تقني فقط');
update public.content_items set status='Published' where slug='phase2-test-publisher';
reset role;
set local role anon;
select set_config('request.jwt.claims','{"role":"anon"}',true);
select set_config('request.jwt.claim.sub','',true);
do $$ begin
 if not exists(select 1 from public.content_items where slug='phase2-test-publisher') then raise exception 'Published missing'; end if;
 if exists(select 1 from public.content_items where slug='phase2-test-owner') then raise exception 'Anonymous draft leak'; end if;
 if not exists(select 1 from public.fatwas where content_id='f2000000-0000-4000-8000-000000000012') then raise exception 'Public detail missing'; end if;
end $$;
reset role;
set local role authenticated;
select set_config('request.jwt.claims','{"sub":"f2000000-0000-4000-8000-000000000003","role":"authenticated","aal":"aal2","user_metadata":{"role":"OWNER"}}',true);
select set_config('request.jwt.claim.sub','f2000000-0000-4000-8000-000000000003',true);
do $$ begin
 if athari_private.is_admin() then raise exception 'Metadata escalation'; end if;
 begin insert into public.content_items(kind,title,slug) values('fatwa','test','phase2-denied'); raise exception 'User insert allowed'; exception when insufficient_privilege then null; end;
end $$;
select set_config('request.jwt.claims','{"sub":"f2000000-0000-4000-8000-000000000001","role":"authenticated","aal":"aal1"}',true);
select set_config('request.jwt.claim.sub','f2000000-0000-4000-8000-000000000001',true);
do $$ begin if athari_private.is_admin() then raise exception 'MFA bypass'; end if; end $$;
select set_config('request.jwt.claims','{"sub":"f2000000-0000-4000-8000-000000000001","role":"authenticated","aal":"aal2"}',true);
do $$ begin
 if not athari_private.is_owner() then raise exception 'Owner denied'; end if;
 if not exists(select 1 from public.audit_logs where table_name='content_items') then raise exception 'Audit missing'; end if;
 if public.normalize_arabic('إِمَام')<>'امام' then raise exception 'Arabic normalization failed'; end if;
end $$;
update public.content_items set status='Draft' where slug='phase2-test-publisher';
reset role;
set local role anon;
select set_config('request.jwt.claims','{"role":"anon"}',true);
select set_config('request.jwt.claim.sub','',true);
do $$ begin if exists(select 1 from public.content_items where slug='phase2-test-publisher') then raise exception 'Unpublished still visible'; end if; end $$;
reset role;
rollback;
select 'PHASE_2_RLS_CHECKS_PASSED' as result;
