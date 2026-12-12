-- Read-only permission checks and existing content visibility.
select has_function_privilege('anon','public.media_claim_job()','EXECUTE') as anon_can_claim,
 has_function_privilege('authenticated','public.media_finish_job(uuid,uuid,text,numeric,integer,integer)','EXECUTE') as authenticated_can_finish,
 has_function_privilege('service_role','public.media_claim_job()','EXECUTE') as worker_can_claim;
select m.id,m.mime_type,m.status,j.status as job_status,v.size_bytes as optimized_bytes,v.duration_seconds
from public.media_assets m left join public.processing_jobs j on j.asset_id=m.id left join public.playback_variants v on v.asset_id=m.id
where m.bucket='athari-direct' order by m.created_at desc limit 20;
