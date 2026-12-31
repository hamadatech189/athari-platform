-- Additive certificate design and durable issuance engine. Existing certificates remain intact.
begin;
create table public.certificate_templates(
 id uuid primary key default gen_random_uuid(),name text not null check(length(trim(name)) between 2 and 120),
 design jsonb not null,active boolean not null default true,created_by uuid references public.profiles(id),created_at timestamptz not null default now(),updated_at timestamptz not null default now()
);
create function athari_private.validate_certificate_design(d jsonb) returns boolean
language plpgsql stable security definer set search_path='' as $$
declare e jsonb; n integer;
begin
 if jsonb_typeof(d) is distinct from 'object' or octet_length(d::text)>40000 or jsonb_typeof(d->'elements') is distinct from 'array' then return false;end if;
 if (d->>'width')::int not between 600 and 2000 or (d->>'height')::int not between 400 and 1600 or d->>'width' is null or d->>'height' is null then return false;end if;
 if coalesce(d->>'background','') !~ '^#[0-9A-Fa-f]{6}$' or coalesce(d->>'border','') !~ '^#[0-9A-Fa-f]{6}$' then return false;end if;
 n:=jsonb_array_length(d->'elements');if n not between 1 and 40 then return false;end if;
 for e in select value from jsonb_array_elements(d->'elements') loop
  if coalesce(e->>'type','') not in ('text','image','qr') or not (e ?& array['x','y','w','h']) then return false;end if;
  if (e->>'x')::numeric not between 0 and 100 or (e->>'y')::numeric not between 0 and 100 or (e->>'w')::numeric not between 1 and 100 or (e->>'h')::numeric not between 1 and 100 or (e->>'x')::numeric+(e->>'w')::numeric>100.01 or (e->>'y')::numeric+(e->>'h')::numeric>100.01 then return false;end if;
  if e->>'type'='text' and (coalesce(e->>'text','')='' or length(e->>'text')>500 or coalesce(e->>'color','') !~ '^#[0-9A-Fa-f]{6}$' or coalesce((e->>'size')::int,0) not between 10 and 150 or coalesce(e->>'align','') not in ('start','center','end') or coalesce(e->>'font','') not in ('naskh','sans')) then return false;end if;
  if e->>'type'='image' and (coalesce(e->>'asset','') !~ '^[0-9a-fA-F-]{36}$' or not exists(select 1 from public.media_assets m where m.id=(e->>'asset')::uuid and m.status='Ready' and m.mime_type in ('image/jpeg','image/png','image/webp'))) then return false;end if;
 end loop;return true;
exception when others then return false;
end $$;
alter table public.certificate_templates add constraint certificate_template_design_check check(athari_private.validate_certificate_design(design));
alter table public.course_certificate_settings add column template_id uuid references public.certificate_templates(id);
alter table public.course_certificates alter column course_id drop not null,add column assessment_id uuid references public.course_assessments(id),add column template_snapshot jsonb,add column certificate_context jsonb not null default '{}',add constraint certificate_subject_check check(num_nonnulls(course_id,assessment_id)=1);
create unique index certificate_exam_one_current on public.course_certificates(user_id,assessment_id) where assessment_id is not null and status in ('pending','issued');
create index certificate_exam_status_idx on public.course_certificates(assessment_id,status);
create table public.exam_certificate_settings(
 assessment_id uuid primary key references public.course_assessments(id),enabled boolean not null default true,pass_percent numeric not null default 60 check(pass_percent between 0 and 100),require_approval boolean not null default true,template_id uuid references public.certificate_templates(id),approved_signature text not null default '' check(length(approved_signature)<=200)
);
create table public.certificate_issue_jobs(
 id uuid primary key default gen_random_uuid(),course_id uuid references public.courses(id),assessment_id uuid references public.course_assessments(id),requested_by uuid not null references public.profiles(id),template_snapshot jsonb,created_at timestamptz not null default now(),finished_at timestamptz,check(num_nonnulls(course_id,assessment_id)=1)
);
create table public.certificate_job_items(
 job_id uuid not null references public.certificate_issue_jobs(id),user_id uuid not null references public.profiles(id),status text not null default 'pending' check(status in ('pending','done','failed')),attempts int not null default 0,certificate_id uuid references public.course_certificates(id),error text,updated_at timestamptz not null default now(),primary key(job_id,user_id)
);
create index certificate_job_pending on public.certificate_job_items(updated_at,job_id,user_id) where status='pending';
alter table public.certificate_templates enable row level security;
alter table public.exam_certificate_settings enable row level security;
alter table public.certificate_issue_jobs enable row level security;
alter table public.certificate_job_items enable row level security;
revoke all on public.certificate_templates,public.exam_certificate_settings,public.certificate_issue_jobs,public.certificate_job_items from public,anon,authenticated;
grant select,insert,update on public.certificate_templates,public.exam_certificate_settings to authenticated;
grant select on public.certificate_issue_jobs,public.certificate_job_items to authenticated;
create policy certificate_templates_staff on public.certificate_templates for all to authenticated using(athari_private.course_staff('certificates.manage')) with check(athari_private.course_staff('certificates.manage'));
create policy exam_certificate_settings_staff on public.exam_certificate_settings for all to authenticated using(athari_private.course_staff('certificates.manage')) with check(athari_private.course_staff('certificates.manage'));
create policy certificate_jobs_read on public.certificate_issue_jobs for select to authenticated using(athari_private.course_staff('certificates.manage'));
create policy certificate_job_items_read on public.certificate_job_items for select to authenticated using(athari_private.course_staff('certificates.manage'));
create function athari_private.exam_certificate_eligible(a uuid,u uuid) returns boolean
language sql stable security definer set search_path='' as $$
select athari_private.member_active(u) and exists(select 1 from public.exam_certificate_settings s join public.course_assessments e on e.id=s.assessment_id join public.assessment_attempts x on x.assessment_id=e.id where s.assessment_id=a and e.course_id is null and s.enabled and x.user_id=u and x.passed is true and x.percent>=s.pass_percent and athari_private.assessment_result_visible(x,e))
$$;
create function athari_private.certificate_snapshot() returns trigger language plpgsql security definer set search_path='' as $$
declare t uuid;
begin
 if tg_op='UPDATE' and old.issued_at is not null then
  if new.template_snapshot is distinct from old.template_snapshot or new.certificate_context is distinct from old.certificate_context or new.student_name is distinct from old.student_name or new.course_title is distinct from old.course_title then raise exception 'Issued certificate snapshot is immutable';end if;
  return new;
 end if;
 if new.template_snapshot is null then
  if new.course_id is not null then select template_id into t from public.course_certificate_settings where course_id=new.course_id;
  else select template_id into t from public.exam_certificate_settings where assessment_id=new.assessment_id;end if;
  select design into new.template_snapshot from public.certificate_templates where id=t;
 end if;
 if new.status='issued' then
  select coalesce(jsonb_build_object('grade',x.score,'percent',x.percent),'{}') into new.certificate_context from public.assessment_attempts x join public.course_assessments a on a.id=x.assessment_id where x.user_id=new.user_id and x.passed and (a.id=new.assessment_id or (new.course_id is not null and a.course_id=new.course_id)) order by x.percent desc nulls last limit 1;
  new.certificate_context:=coalesce(new.certificate_context,'{}');
  if new.course_id is not null then new.certificate_context:=new.certificate_context||jsonb_build_object('completion',(select coalesce(round(100.0*count(p.lesson_id)/nullif(count(l.id),0),2),0) from public.course_lessons l join public.course_sections s on s.id=l.section_id and s.published left join public.course_lesson_progress p on p.lesson_id=l.id and p.user_id=new.user_id and p.completed_at is not null where l.course_id=new.course_id and l.published));end if;
 end if;
 return new;
end $$;
create trigger certificate_snapshot_guard before insert or update on public.course_certificates for each row execute function athari_private.certificate_snapshot();
create function public.queue_certificate_job(p_course uuid,p_assessment uuid,p_users uuid[],p_template uuid,p_all boolean) returns uuid
language plpgsql security definer set search_path='' as $$
declare j uuid;d jsonb;t uuid;
begin
 if not athari_private.course_staff('certificates.manage') or num_nonnulls(p_course,p_assessment)<>1 or (not p_all and coalesce(cardinality(p_users),0) not between 1 and 2000) then raise exception 'Invalid request';end if;
 if p_course is not null and not exists(select 1 from public.courses where id=p_course) then raise exception 'Course missing';end if;
 if p_assessment is not null and not exists(select 1 from public.exam_certificate_settings s join public.course_assessments a on a.id=s.assessment_id where a.id=p_assessment and a.course_id is null and s.enabled) then raise exception 'Exam certificates not enabled';end if;
 t:=p_template;
 if t is null then if p_course is not null then select template_id into t from public.course_certificate_settings where course_id=p_course;else select template_id into t from public.exam_certificate_settings where assessment_id=p_assessment;end if;end if;
 if t is not null then select design into d from public.certificate_templates where id=t and active;if not found then raise exception 'Template unavailable';end if;end if;
 insert into public.certificate_issue_jobs(course_id,assessment_id,requested_by,template_snapshot) values(p_course,p_assessment,auth.uid(),d) returning id into j;
 if p_course is not null then
  insert into public.certificate_job_items(job_id,user_id) select j,e.user_id from public.course_enrollments e where e.course_id=p_course and e.status='active' and (p_all or e.user_id=any(p_users)) and athari_private.certificate_eligible(p_course,e.user_id) and athari_private.member_active(e.user_id) on conflict do nothing;
 else
  insert into public.certificate_job_items(job_id,user_id) select distinct j,x.user_id from public.assessment_attempts x where x.assessment_id=p_assessment and (p_all or x.user_id=any(p_users)) and athari_private.exam_certificate_eligible(p_assessment,x.user_id) on conflict do nothing;
 end if;
 if not exists(select 1 from public.certificate_job_items where job_id=j) then raise exception 'No eligible students';end if;
 return j;
end $$;
create function athari_private.process_certificate_jobs(p_limit int default 100) returns integer
language plpgsql security definer set search_path='' as $$
declare i record;cid uuid;name text;title text;cfg public.course_certificate_settings;sig text;style text;n int:=0;
begin
 for i in select q.*,j.course_id,j.assessment_id,j.requested_by,j.template_snapshot from public.certificate_job_items q join public.certificate_issue_jobs j on j.id=q.job_id where q.status='pending' order by q.updated_at,q.job_id,q.user_id for update of q skip locked limit least(greatest(p_limit,1),200) loop
  begin
   if not athari_private.member_active(i.user_id) or (i.course_id is not null and not athari_private.certificate_eligible(i.course_id,i.user_id)) or (i.assessment_id is not null and not athari_private.exam_certificate_eligible(i.assessment_id,i.user_id)) then raise exception 'No longer eligible';end if;
   perform pg_advisory_xact_lock(hashtextextended(i.user_id::text||coalesce(i.course_id,i.assessment_id)::text,87));
   select id into cid from public.course_certificates where user_id=i.user_id and course_id is not distinct from i.course_id and assessment_id is not distinct from i.assessment_id and status in ('pending','issued') for update;
   if cid is not null then
    update public.course_certificates set status='issued',issued_at=now(),approved_by=i.requested_by,template_snapshot=coalesce(i.template_snapshot,template_snapshot) where id=cid and status='pending';
   else
    select display_name into name from public.profiles where id=i.user_id;
    if length(trim(coalesce(name,'')))<2 then raise exception 'Profile incomplete';end if;
    if i.course_id is not null then select c.title into title from public.courses c where c.id=i.course_id;cfg:=athari_private.certificate_config(i.course_id);sig:=cfg.approved_signature;style:=cfg.template;
    else select a.title,s.approved_signature into title,sig from public.course_assessments a join public.exam_certificate_settings s on s.assessment_id=a.id where a.id=i.assessment_id;style:='classic';end if;
    insert into public.course_certificates(user_id,course_id,assessment_id,student_name,course_title,status,issued_at,approved_by,template,approved_signature,template_snapshot)
    values(i.user_id,i.course_id,i.assessment_id,name,title,'issued',now(),i.requested_by,style,coalesce(sig,''),i.template_snapshot) returning id into cid;
   end if;
   insert into public.user_notifications(user_id,event_key,notification_type,title,body,href) select user_id,'certificate:'||id||':issued','certificate','صدرت شهادتك العلمية',left(course_title,500),'/account/certificates' from public.course_certificates where id=cid on conflict(user_id,event_key) do nothing;
   update public.certificate_job_items set status='done',certificate_id=cid,attempts=attempts+1,error=null,updated_at=now() where job_id=i.job_id and user_id=i.user_id;
  exception when others then
   update public.certificate_job_items set status=case when attempts>=2 then 'failed' else 'pending' end,attempts=attempts+1,error=left(sqlerrm,200),updated_at=now() where job_id=i.job_id and user_id=i.user_id;
  end;n:=n+1;
 end loop;
 update public.certificate_issue_jobs j set finished_at=now() where finished_at is null and not exists(select 1 from public.certificate_job_items pending_item where pending_item.job_id=j.id and pending_item.status='pending');
 return n;
end $$;
create function public.certificate_job_progress() returns table(id uuid,course_id uuid,assessment_id uuid,created_at timestamptz,finished_at timestamptz,total bigint,done bigint,failed bigint,pending bigint)
language sql stable security definer set search_path='' as $$
 select j.id,j.course_id,j.assessment_id,j.created_at,j.finished_at,count(i.user_id),count(*)filter(where i.status='done'),count(*)filter(where i.status='failed'),count(*)filter(where i.status='pending') from public.certificate_issue_jobs j join public.certificate_job_items i on i.job_id=j.id where athari_private.course_staff('certificates.manage') group by j.id order by j.created_at desc limit 100
$$;
create function public.retry_certificate_job(p_job uuid) returns void
language plpgsql security definer set search_path='' as $$
begin if not athari_private.course_staff('certificates.manage') then raise exception 'Access denied';end if;
 update public.certificate_job_items set status='pending',attempts=0,error=null,updated_at=now() where job_id=p_job and status='failed';
 update public.certificate_issue_jobs set finished_at=null where id=p_job and exists(select 1 from public.certificate_job_items where job_id=p_job and status='pending');
end $$;
revoke all on function athari_private.validate_certificate_design(jsonb),athari_private.exam_certificate_eligible(uuid,uuid),athari_private.certificate_snapshot(),athari_private.process_certificate_jobs(int) from public,anon,authenticated;
grant execute on function athari_private.validate_certificate_design(jsonb) to authenticated;
revoke all on function public.queue_certificate_job(uuid,uuid,uuid[],uuid,boolean),public.certificate_job_progress(),public.retry_certificate_job(uuid) from public,anon,authenticated;
grant execute on function public.queue_certificate_job(uuid,uuid,uuid[],uuid,boolean),public.certificate_job_progress(),public.retry_certificate_job(uuid) to authenticated;
do $$ begin if exists(select 1 from pg_extension where extname='pg_cron') then perform cron.schedule('athari-certificate-jobs','* * * * *','select athari_private.process_certificate_jobs(100)');end if;end $$;

create function public.student_exam_certificate_eligibility() returns table(assessment_id uuid,title text,eligible boolean)
language sql stable security definer set search_path='' as $$
select e.id,e.title,athari_private.exam_certificate_eligible(e.id,auth.uid()) from public.exam_certificate_settings s join public.course_assessments e on e.id=s.assessment_id where s.enabled and e.course_id is null and exists(select 1 from public.assessment_attempts x where x.assessment_id=e.id and x.user_id=auth.uid())
$$;
create function public.request_exam_certificate(p_exam uuid) returns uuid
language plpgsql security definer set search_path='' as $$
declare uid uuid:=auth.uid();cfg public.exam_certificate_settings;title text;name text;cid uuid;
begin
 if uid is null or not athari_private.exam_certificate_eligible(p_exam,uid) then raise exception 'Not eligible';end if;
 perform pg_advisory_xact_lock(hashtextextended(uid::text||p_exam::text,87));
 select id into cid from public.course_certificates where user_id=uid and assessment_id=p_exam order by (status in ('pending','issued')) desc,requested_at desc limit 1;
 if cid is not null then return cid;end if;
 select * into cfg from public.exam_certificate_settings where assessment_id=p_exam;
 select a.title into title from public.course_assessments a where a.id=p_exam;select display_name into name from public.profiles where id=uid;
 if length(trim(coalesce(name,'')))<2 then raise exception 'Profile incomplete';end if;
 insert into public.course_certificates(user_id,assessment_id,student_name,course_title,status,issued_at,template,approved_signature) values(uid,p_exam,name,title,case when cfg.require_approval then 'pending' else 'issued' end,case when cfg.require_approval then null else now() end,'classic',cfg.approved_signature) returning id into cid;
 if not cfg.require_approval then insert into public.user_notifications(user_id,event_key,notification_type,title,body,href) values(uid,'certificate:'||cid||':issued','certificate','صدرت شهادتك العلمية',left(title,500),'/account/certificates') on conflict(user_id,event_key) do nothing;end if;
 return cid;
end $$;
create or replace function public.review_course_certificate(p_id uuid,p_decision text,p_note text default '') returns void
language plpgsql security definer set search_path='' as $$
declare x public.course_certificates;
begin
 if not athari_private.course_staff('certificates.manage') or p_decision not in ('issued','revoked') or length(coalesce(p_note,''))>1000 then raise exception 'Access denied';end if;
 select * into x from public.course_certificates where id=p_id for update;if not found then raise exception 'Certificate missing';end if;
 if p_decision='issued' then
 if x.status<>'pending' or not(case when x.course_id is not null then athari_private.certificate_eligible(x.course_id,x.user_id) else athari_private.exam_certificate_eligible(x.assessment_id,x.user_id) end) then raise exception 'Not eligible';end if;
 update public.course_certificates set status='issued',issued_at=now(),approved_by=auth.uid() where id=x.id;
 else
 if x.status not in ('issued','pending') then raise exception 'Certificate already revoked';end if;
 update public.course_certificates set status='revoked',revoked_at=now(),revoked_by=auth.uid(),revocation_note=coalesce(p_note,'') where id=x.id;
 end if;
 insert into public.user_notifications(user_id,event_key,notification_type,title,body,href) values(x.user_id,'certificate:'||x.id||':'||p_decision,'certificate',case when p_decision='issued' then 'صدرت شهادتك العلمية' else 'أُلغيت شهادتك العلمية' end,left(x.course_title,500),'/account/certificates') on conflict(user_id,event_key) do nothing;
end $$;
create function public.certificate_design_asset(p_cert uuid,p_asset uuid) returns table(provider text,bucket text,object_path text,mime_type text)
language sql stable security definer set search_path='' as $$
 select m.provider,m.bucket,m.object_path,m.mime_type from public.course_certificates c join public.media_assets m on m.id=p_asset where c.id=p_cert and c.user_id=auth.uid() and c.status='issued' and m.status='Ready' and m.mime_type in ('image/jpeg','image/png','image/webp') and exists(select 1 from jsonb_array_elements(c.template_snapshot->'elements') e where e->>'type'='image' and e->>'asset'=p_asset::text)
$$;
create function athari_private.certificate_storage_visible(p_bucket text,p_path text) returns boolean
language sql stable security definer set search_path='' as $$
 select exists(select 1 from public.media_assets m join public.course_certificates c on c.user_id=auth.uid() and c.status='issued' where m.bucket=p_bucket and m.object_path=p_path and m.provider='supabase' and m.status='Ready' and m.mime_type in ('image/jpeg','image/png','image/webp') and exists(select 1 from jsonb_array_elements(c.template_snapshot->'elements') e where e->>'type'='image' and e->>'asset'=m.id::text))
$$;
revoke all on function public.student_exam_certificate_eligibility(),public.request_exam_certificate(uuid),public.certificate_design_asset(uuid,uuid),athari_private.certificate_storage_visible(text,text) from public,anon,authenticated;
grant execute on function public.student_exam_certificate_eligibility(),public.request_exam_certificate(uuid),public.certificate_design_asset(uuid,uuid),athari_private.certificate_storage_visible(text,text) to authenticated;
create policy certificate_design_storage_read on storage.objects for select to authenticated using(athari_private.certificate_storage_visible(bucket_id,name));
commit;
