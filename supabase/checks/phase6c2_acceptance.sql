select
 to_regclass('public.r2_upload_reservations') is not null as ledger_exists,
 not has_table_privilege('anon','public.r2_upload_reservations','SELECT') as anonymous_ledger_denied,
 not has_table_privilege('authenticated','public.r2_upload_reservations','INSERT') as direct_reservation_denied,
 not has_function_privilege('authenticated','public.r2_finish_upload(uuid,text,text,text,bigint)','EXECUTE') as direct_registration_denied,
 has_function_privilege('service_role','public.r2_finish_upload(uuid,text,text,text,bigint)','EXECUTE') as server_registration_allowed;
