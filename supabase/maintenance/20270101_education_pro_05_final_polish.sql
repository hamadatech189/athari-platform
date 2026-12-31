-- Final educational controls, automatic issuance, and filtered analytics.
begin;
alter table public.course_certificate_settings add column auto_issue boolean not null default false;
alter table public.exam_certificate_settings add column auto_issue boolean not null default false;
create index certificate_job_user_lookup on public.certificate_job_items(user_id,job_id);
create index certificate_issued_history on public.course_certificates(user_id,course_id,assessment_id);
create function athari_private.enqueue_automatic_certificates() returns int
language plpgsql security definer set search_path='' as $$
declare s record;job_uuid uuid;n int:=0;users uuid[];actor uuid;
begin
 if not pg_try_advisory_xact_lock(879133) then return 0;end if;
 -- A template/configured subject originates from administration; automatic jobs are
 -- attributed to an existing owner account, never an arbitrary student.
 select ur.user_id into actor from public.user_roles ur join public.profiles p on p.id=ur.user_id where to_jsonb(ur)->>'role'='OWNER' and coalesce((to_jsonb(ur)->>'active')::boolean,true) and not p.account_suspended order by ur.user_id limit 1;
 if actor is null then return 0;end if;
 for s in select c.course_id,null::uuid assessment_id,c.template_id from public.course_certificate_settings c where c.enabled and c.auto_issue and not c.require_approval union all select null,e.assessment_id,e.template_id from public.exam_certificate_settings e where e.enabled and e.auto_issue and not e.require_approval loop
  if s.course_id is not null then
   select array_agg(x.user_id) into users from (select e.user_id from public.course_enrollments e where e.course_id=s.course_id and e.status='active' and athari_private.member_active(e.user_id) and athari_private.certificate_eligible(s.course_id,e.user_id)
   and not exists(select 1 from public.course_certificates c where c.course_id=s.course_id and c.user_id=e.user_id)
   and not exists(select 1 from public.certificate_job_items i join public.certificate_issue_jobs j on j.id=i.job_id where j.course_id=s.course_id and i.user_id=e.user_id) limit 500) x;
  else
   select array_agg(x.user_id) into users from (select distinct t.user_id from public.assessment_attempts t where t.assessment_id=s.assessment_id and athari_private.exam_certificate_eligible(s.assessment_id,t.user_id)
   and not exists(select 1 from public.course_certificates c where c.assessment_id=s.assessment_id and c.user_id=t.user_id)
   and not exists(select 1 from public.certificate_job_items i join public.certificate_issue_jobs j on j.id=i.job_id where j.assessment_id=s.assessment_id and i.user_id=t.user_id) limit 500) x;
  end if;
  if coalesce(cardinality(users),0)>0 then
   insert into public.certificate_issue_jobs(course_id,assessment_id,requested_by,template_snapshot) values(s.course_id,s.assessment_id,actor,(select design from public.certificate_templates where id=s.template_id and active)) returning id into job_uuid;
   insert into public.certificate_job_items(job_id,user_id) select job_uuid,u from unnest(users) u on conflict do nothing;n:=n+cardinality(users);
  end if;
 end loop;return n;
end $$;
revoke all on function athari_private.enqueue_automatic_certificates() from public,anon,authenticated;
do $$ begin if exists(select 1 from pg_extension where extname='pg_cron') then perform cron.schedule('athari-auto-certificate-queue','*/5 * * * *','select athari_private.enqueue_automatic_certificates()');end if;end $$;
create function public.certificate_candidates(p_course uuid default null,p_exam uuid default null,p_query text default '',p_offset int default 0) returns table(id uuid,display_name text,eligible boolean)
language sql stable security definer set search_path='' as $$
select p.id,p.display_name,case when p_course is not null then athari_private.certificate_eligible(p_course,p.id) else athari_private.exam_certificate_eligible(p_exam,p.id) end from public.profiles p where athari_private.course_staff('certificates.manage') and num_nonnulls(p_course,p_exam)=1 and athari_private.member_active(p.id)
and (coalesce(p_query,'')='' or p.display_name ilike '%'||left(p_query,120)||'%') and (p_course is not null and exists(select 1 from public.course_enrollments e where e.course_id=p_course and e.user_id=p.id and e.status='active') or p_exam is not null and exists(select 1 from public.assessment_attempts a where a.assessment_id=p_exam and a.user_id=p.id))
order by p.display_name,p.id offset greatest(0,p_offset) limit 51
$$;
revoke all on function public.certificate_candidates(uuid,uuid,text,int) from public,anon,authenticated;grant execute on function public.certificate_candidates(uuid,uuid,text,int) to authenticated;
create function public.exam_score_distribution(p_exam uuid) returns table(bucket text,students bigint)
language sql stable security definer set search_path='' as $$
select case when percent<20 then '0–19' when percent<40 then '20–39' when percent<60 then '40–59' when percent<80 then '60–79' else '80–100' end,count(*) from public.assessment_attempts where assessment_id=p_exam and percent is not null and (athari_private.course_staff('assessments.manage') or athari_private.course_staff('courses.reports')) group by 1 order by 1
$$;
create function public.course_engagement_report(p_course uuid default null,p_days int default 30) returns table(course_id uuid,course_title text,lesson_title text,watch_seconds bigint,students bigint)
language sql stable security definer set search_path='' as $$
 select c.id,c.title,l.title,coalesce(sum(p.watched_seconds),0),count(distinct p.user_id) from public.course_lessons l join public.courses c on c.id=l.course_id left join public.course_lesson_progress p on p.lesson_id=l.id and p.updated_at>=now()-make_interval(days=>least(greatest(p_days,1),366))
 where athari_private.course_staff('courses.reports') and (p_course is null or c.id=p_course) group by c.id,l.id order by coalesce(sum(p.watched_seconds),0) desc,l.id limit 50
$$;
revoke all on function public.exam_score_distribution(uuid),public.course_engagement_report(uuid,int) from public,anon,authenticated;grant execute on function public.exam_score_distribution(uuid),public.course_engagement_report(uuid,int) to authenticated;
create or replace function athari_private.certificate_eligible(p_course uuid,p_user uuid) returns boolean
language plpgsql stable security definer set search_path='' as $$
declare cfg public.course_certificate_settings;
begin
 cfg:=athari_private.certificate_config(p_course);
 if not coalesce(cfg.enabled,false) or not exists(select 1 from public.course_enrollments e join public.courses c on c.id=e.course_id where e.course_id=p_course and e.user_id=p_user and e.status='active' and c.status in ('ongoing','completed','archived')) then return false;end if;
 if cfg.require_completion and (
 not exists(select 1 from public.course_lessons l join public.course_sections s on s.id=l.section_id where l.course_id=p_course and l.published and s.published)
 or exists(select 1 from public.course_lessons l join public.course_sections s on s.id=l.section_id where l.course_id=p_course and l.published and s.published and not exists(select 1 from public.course_lesson_progress p where p.lesson_id=l.id and p.user_id=p_user and p.completed_at is not null))
 ) then return false;end if;
 if cfg.require_pass and (
 not exists(select 1 from public.course_assessments a where a.course_id=p_course and a.status='published' and (a.id=cfg.assessment_id or cfg.assessment_id is null and a.is_final))
 or exists(select 1 from public.course_assessments a where a.course_id=p_course and a.status='published' and (a.id=cfg.assessment_id or cfg.assessment_id is null and a.is_final) and not exists(select 1 from public.assessment_attempts x where x.assessment_id=a.id and x.user_id=p_user and x.passed is true and x.percent>=cfg.pass_percent and athari_private.assessment_result_visible(x,a)))
 ) then return false;end if;
 if exists(select 1 from public.course_assessments a where a.course_id=p_course and a.is_required and a.status in ('published','scheduled','ended') and (a.published_at is null or a.published_at<=now()) and (a.audience_mode='all' or exists(select 1 from public.assessment_audience au where au.assessment_id=a.id and au.user_id=p_user)) and not exists(select 1 from public.assessment_attempts x where x.assessment_id=a.id and x.user_id=p_user and x.passed is true and athari_private.assessment_result_visible(x,a))) then return false;end if;
 return true;
end $$;
create or replace function public.reissue_course_certificate(p_id uuid) returns uuid
language plpgsql security definer set search_path='' as $$
declare x public.course_certificates;cfg public.course_certificate_settings;rid uuid;c public.courses;name text;title text;sig text;style text;
begin
 if not athari_private.course_staff('certificates.manage') then raise exception 'Access denied';end if;
 select * into x from public.course_certificates where id=p_id and status='revoked' and issued_at is not null for update;
 if not found or not(case when x.course_id is not null then athari_private.certificate_eligible(x.course_id,x.user_id) else athari_private.exam_certificate_eligible(x.assessment_id,x.user_id) end) then raise exception 'Not eligible for reissue';end if;
 perform pg_advisory_xact_lock(hashtextextended(x.user_id::text||coalesce(x.course_id,x.assessment_id)::text,87));
 if exists(select 1 from public.course_certificates where user_id=x.user_id and course_id is not distinct from x.course_id and assessment_id is not distinct from x.assessment_id and status in ('pending','issued')) then raise exception 'Current certificate exists';end if;
 select display_name into name from public.profiles where id=x.user_id;
 if x.course_id is not null then cfg:=athari_private.certificate_config(x.course_id);select * into c from public.courses where id=x.course_id;title:=c.title;sig:=cfg.approved_signature;style:=cfg.template;
 else select a.title,s.approved_signature into title,sig from public.course_assessments a join public.exam_certificate_settings s on s.assessment_id=a.id where a.id=x.assessment_id;style:='classic';end if;
 insert into public.course_certificates(user_id,course_id,assessment_id,student_name,course_title,status,issued_at,approved_by,template,approved_signature,reissued_from)
 values(x.user_id,x.course_id,x.assessment_id,name,title,'issued',now(),auth.uid(),style,coalesce(sig,''),x.id) returning id into rid;
 insert into public.user_notifications(user_id,event_key,notification_type,title,body,href) values(x.user_id,'certificate:'||rid||':issued','certificate','أُعيد إصدار شهادتك العلمية',left(title,500),'/account/certificates') on conflict(user_id,event_key) do nothing;
 return rid;
end $$;
commit;
