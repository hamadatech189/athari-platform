-- Read-only post-release verification. All booleans must be true after the repair.
select
 not has_column_privilege('anon','public.fatwa_submissions','answer','insert') as guest_cannot_submit_answer,
 not has_column_privilege('authenticated','public.fatwa_submissions','status','insert') as member_cannot_choose_fatwa_status,
 has_column_privilege('anon','public.fatwa_submissions','question','insert') as guest_can_submit_question,
 has_column_privilege('authenticated','public.content_comments','body','insert') as member_can_submit_comment,
 not has_column_privilege('authenticated','public.content_comments','reviewed_by','insert') as member_cannot_forge_comment_reviewer,
 has_column_privilege('authenticated','public.content_reports','reason','insert') as member_can_submit_report,
 not has_column_privilege('authenticated','public.content_reports','admin_note','insert') as member_cannot_forge_report_note,
 not has_column_privilege('authenticated','public.content_reports','status','insert') as member_cannot_choose_report_status;
select count(*) filter(where not relrowsecurity) as public_tables_without_rls from pg_class c join pg_namespace n on n.oid=c.relnamespace where n.nspname='public' and relkind in ('r','p');
-- Optional index patch: expect 49 audit indexes after applying it.
select count(*) as audit_fk_indexes from pg_indexes where indexname like 'athari_audit_fk_%';
