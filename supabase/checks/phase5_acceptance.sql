-- DEVELOPMENT ONLY. All test data rolled back; does not require changing the existing owner.
begin;
insert into auth.users(id,email) values ('f5000000-0000-4000-8000-000000000001','phase5-publisher@example.invalid'),('f5000000-0000-4000-8000-000000000002','phase5-user@example.invalid');
insert into public.user_roles(user_id,role) values ('f5000000-0000-4000-8000-000000000001','PUBLISHER');
set local role authenticated;
select set_config('request.jwt.claims','{"sub":"f5000000-0000-4000-8000-000000000001","role":"authenticated","aal":"aal2"}',true);
select set_config('request.jwt.claim.sub','f5000000-0000-4000-8000-000000000001',true);
do $$
declare cid uuid;
begin
 cid:=public.admin_save_content(null,'fatwa','{"title":"اختبار تقني فقط","slug":"phase5-test-only","speaker":"اختبار"}','{"question":"اختبار","answer":"اختبار","source":"اختبار تقني"}',true,'{}');
 if not exists(select 1 from public.content_items where id=cid and status='Published') then raise exception 'Publish failed'; end if;
 begin perform public.admin_publisher('phase5-user@example.invalid',true); raise exception 'Publisher escalation allowed'; exception when raise_exception then if sqlerrm<>'Access denied' then raise; end if; end;
 begin perform public.admin_accounts(); raise exception 'Publisher accounts access allowed'; exception when raise_exception then if sqlerrm<>'Access denied' then raise; end if; end;
 begin perform public.admin_save_content(null,'audio','{"title":"اختبار","slug":"phase5-invalid-media","speaker":"اختبار"}','{}',true,'{}'); raise exception 'Incomplete media published'; exception when raise_exception then if sqlerrm<>'Content details required' then raise; end if; end;
 if exists(select 1 from public.content_items where slug='phase5-invalid-media') then raise exception 'Atomic rollback failed'; end if;
end $$;
reset role;
set local role anon;
select set_config('request.jwt.claims','{"role":"anon"}',true);
select set_config('request.jwt.claim.sub','',true);
do $$ begin
 if not exists(select 1 from public.content_items where slug='phase5-test-only' and status='Published') then raise exception 'Public item missing'; end if;
 if has_function_privilege('anon','public.admin_save_content(uuid,public.content_kind,jsonb,jsonb,boolean,uuid[])','execute') then raise exception 'Anon write access'; end if;
end $$;
reset role;
set local role authenticated;
select set_config('request.jwt.claims','{"sub":"f5000000-0000-4000-8000-000000000002","role":"authenticated","aal":"aal2"}',true);
select set_config('request.jwt.claim.sub','f5000000-0000-4000-8000-000000000002',true);
do $$ begin
 begin perform public.admin_save_content(null,'fatwa','{}','{}',false,'{}'); raise exception 'User write allowed'; exception when raise_exception then if sqlerrm<>'Access denied' then raise; end if; end;
end $$;
reset role;
rollback;
select 'PHASE_5_ADMIN_CHECKS_PASSED' as result;
