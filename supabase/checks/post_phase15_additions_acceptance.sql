-- Read-only acceptance checks for the additive post-Phase-15 development migrations.
-- Run only after applying all additive migrations through 20261216000900 to a DEVELOPMENT database.
-- This script performs no INSERT/UPDATE/DELETE/DDL.
do $$
declare missing text[] := '{}'; n integer;
begin
 if to_regclass('public.fatwa_submissions') is null then missing:=array_append(missing,'fatwa_submissions'); end if;
 if to_regclass('public.courses') is null then missing:=array_append(missing,'courses'); end if;
 if to_regclass('public.course_sections') is null then missing:=array_append(missing,'course_sections'); end if;
 if to_regclass('public.course_lessons') is null then missing:=array_append(missing,'course_lessons'); end if;
 if to_regclass('public.course_enrollments') is null then missing:=array_append(missing,'course_enrollments'); end if;
 if to_regclass('public.course_lesson_progress') is null then missing:=array_append(missing,'course_lesson_progress'); end if;
 if to_regclass('public.assessments') is null then missing:=array_append(missing,'assessments'); end if;
 if to_regclass('public.assessment_attempts') is null then missing:=array_append(missing,'assessment_attempts'); end if;
 if to_regclass('public.assessment_answers') is null then missing:=array_append(missing,'assessment_answers'); end if;
 if to_regclass('public.push_subscriptions') is null then missing:=array_append(missing,'push_subscriptions'); end if;
 if to_regclass('public.push_delivery_queue') is null then missing:=array_append(missing,'push_delivery_queue'); end if;
 if to_regprocedure('public.claim_push_delivery_jobs(integer)') is null then missing:=array_append(missing,'claim_push_delivery_jobs(integer)'); end if;
 if to_regprocedure('public.finish_push_delivery_job(uuid,text,text)') is null then missing:=array_append(missing,'finish_push_delivery_job(uuid,text,text)'); end if;
 if to_regprocedure('public.retry_push_delivery_job(uuid,text)') is null then missing:=array_append(missing,'retry_push_delivery_job(uuid,text)'); end if;
 if to_regclass('public.geo_countries') is null then missing:=array_append(missing,'geo_countries'); end if;
 if to_regclass('public.geo_admin_areas') is null then missing:=array_append(missing,'geo_admin_areas'); end if;
 if to_regclass('public.geo_localities') is null then missing:=array_append(missing,'geo_localities'); end if;
 if to_regprocedure('public.publish_fatwa_submission(uuid,text,text)') is null then missing:=array_append(missing,'publish_fatwa_submission(uuid,text,text)'); end if;
 if to_regprocedure('public.grade_short_answer(uuid,numeric,text)') is null then missing:=array_append(missing,'grade_short_answer(uuid,numeric,text)'); end if;
 if to_regprocedure('public.admin_learning_overview()') is null then missing:=array_append(missing,'admin_learning_overview()'); end if;
 if to_regprocedure('public.admin_course_performance_report()') is null then missing:=array_append(missing,'admin_course_performance_report()'); end if;
 if to_regprocedure('public.admin_assessment_performance_report()') is null then missing:=array_append(missing,'admin_assessment_performance_report()'); end if;
 if to_regprocedure('public.admin_student_learning_report(text,integer,integer)') is null then missing:=array_append(missing,'admin_student_learning_report(text,integer,integer)'); end if;
 if to_regprocedure('public.admin_student_course_detail(uuid)') is null then missing:=array_append(missing,'admin_student_course_detail(uuid)'); end if;
 if to_regprocedure('public.admin_student_assessment_detail(uuid)') is null then missing:=array_append(missing,'admin_student_assessment_detail(uuid)'); end if;
 if to_regprocedure('public.start_assessment_attempt(uuid)') is null then missing:=array_append(missing,'start_assessment_attempt(uuid)'); end if;
 if to_regprocedure('public.save_assessment_answer(uuid,uuid,uuid[],text)') is null then missing:=array_append(missing,'save_assessment_answer(uuid,uuid,uuid[],text)'); end if;
 if to_regprocedure('public.submit_assessment_attempt(uuid)') is null then missing:=array_append(missing,'submit_assessment_attempt(uuid)'); end if;
 if to_regprocedure('public.webpush_admin_authorized()') is null then missing:=array_append(missing,'webpush_admin_authorized()'); end if;
 if cardinality(missing)>0 then raise exception 'POST_PHASE15_MISSING_OBJECTS: %',array_to_string(missing,', '); end if;

 select count(*) into n from public.geo_admin_areas;
 if n<90 then raise exception 'POST_PHASE15_GEOGRAPHY_SEED_INCOMPLETE: found only % administrative areas; expected at least 90 starter rows',n; end if;

 if not exists(select 1 from pg_policies where schemaname='public' and tablename='fatwa_submissions' and policyname='fatwa_submissions_admin_read') then
   raise exception 'POST_PHASE15_MISSING_POLICY: fatwa_submissions_admin_read';
 end if;
 if not exists(select 1 from pg_policies where schemaname='public' and tablename='push_subscriptions' and policyname='push_subscriptions_own_read') then
   raise exception 'POST_PHASE15_MISSING_POLICY: push_subscriptions_own_read';
 end if;
 if not exists(select 1 from pg_policies where schemaname='public' and tablename='geo_localities' and policyname='geo_localities_read') then
   raise exception 'POST_PHASE15_MISSING_POLICY: geo_localities_read';
 end if;
 if has_table_privilege('authenticated','public.assessment_answers','INSERT') then
   raise exception 'POST_PHASE15_UNSAFE_GRANT: authenticated can directly insert assessment answers';
 end if;
 if has_table_privilege('authenticated','public.assessment_attempts','INSERT') then
   raise exception 'POST_PHASE15_UNSAFE_GRANT: authenticated can directly insert assessment attempts';
 end if;

 raise notice 'POST_PHASE15_ADDITIONS_CHECKS_PASSED';
 raise notice 'Administrative areas found: %',n;
end $$;
