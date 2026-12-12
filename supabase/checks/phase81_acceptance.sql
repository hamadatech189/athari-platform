begin;
do $$ begin
 if not has_function_privilege('anon','public.fatwa_search(text,uuid,boolean,integer,integer)','EXECUTE') then raise exception 'Fatwa search unavailable'; end if;
 if has_function_privilege('anon','public.record_engagement(text,text)','EXECUTE') or has_function_privilege('anon','public.engagement_report()','EXECUTE') or has_function_privilege('anon','public.prune_engagement()','EXECUTE') then raise exception 'Anonymous analytics privileges'; end if;
 if has_table_privilege('authenticated','athari_private.engagement_seen','SELECT,INSERT,UPDATE,DELETE') or has_table_privilege('authenticated','public.engagement_daily','INSERT,UPDATE,DELETE') then raise exception 'Raw analytics privileges'; end if;
 if not exists(select 1 from pg_policies where schemaname='public' and tablename='engagement_daily' and policyname='engagement_owner') then raise exception 'Analytics RLS policy missing'; end if;
end $$;
select set_config('athari.test_owner',coalesce((select user_id::text from public.user_roles where role='OWNER' and active limit 1),''),true) is not null as owner_prepared;
set local role anon;
select set_config('request.jwt.claims','{"role":"anon"}',true),set_config('request.jwt.claim.sub','',true);
do $$ begin
 if exists(select 1 from public.fatwa_search('',null,false,0,50) f left join public.content_items c on c.id=f.id where c.id is null or c.status<>'Published' or c.deleted_at is not null or c.published_at>now()) then raise exception 'Unpublished fatwa exposed'; end if;
 perform * from public.fatwa_search('ما حكم الصلاة',null,false,0,5);
end $$;
reset role;
set local role authenticated;
select set_config('request.jwt.claim.sub','00000000-0000-4000-8000-000000000000',true),set_config('request.jwt.claims','{"sub":"00000000-0000-4000-8000-000000000000","role":"authenticated","aal":"aal2"}',true);
do $$ begin
 if exists(select 1 from public.engagement_daily) then raise exception 'Non-owner analytics exposure'; end if;
 begin perform * from public.engagement_report(); raise exception 'Report exposed'; exception when raise_exception then if sqlerrm<>'Access denied' then raise; end if; end;
end $$;
do $$ declare who text:=current_setting('athari.test_owner'); begin
 if who='' then raise exception 'No active OWNER'; end if;
 perform set_config('request.jwt.claim.sub',who,true);
 perform set_config('request.jwt.claims',json_build_object('sub',who,'role','authenticated','aal','aal2')::text,true);
 if not athari_private.is_owner() then raise exception 'Owner access missing'; end if;
 perform * from public.engagement_report();
 perform public.record_engagement('visit','site');
 if public.record_engagement('visit','site') then raise exception 'Duplicate visit counted'; end if;
 if public.record_engagement('listen','not-a-uuid') then raise exception 'Invalid listen counted'; end if;
end $$;
reset role;
rollback;
select 'PHASE_81_CHECKS_PASSED' as result;
