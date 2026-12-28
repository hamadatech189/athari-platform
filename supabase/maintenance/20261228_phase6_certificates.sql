-- Certificate settings and immutable issued snapshots with opaque public verification codes.
create table public.course_certificate_settings(
 course_id uuid primary key references public.courses(id),enabled boolean not null default true,
 require_completion boolean not null default true,require_pass boolean not null default false,
 assessment_id uuid references public.course_assessments(id),pass_percent numeric not null default 60 check(pass_percent between 0 and 100),
 require_approval boolean not null default false,template text not null default 'classic' check(template in ('classic','modern')),
 approved_signature text not null default '' check(length(approved_signature)<=200),updated_at timestamptz not null default now()
);
create table public.course_certificates(
 id uuid primary key default gen_random_uuid(),verification_code uuid not null unique default gen_random_uuid(),
 certificate_number bigint generated always as identity unique,
 user_id uuid not null references public.profiles(id),course_id uuid not null references public.courses(id),
 student_name text not null,course_title text not null,
 status text not null check(status in ('pending','issued','revoked')),requested_at timestamptz not null default now(),
 issued_at timestamptz,approved_by uuid references public.profiles(id),revoked_at timestamptz,revoked_by uuid references public.profiles(id),
 revocation_note text not null default '',template text not null,approved_signature text not null default '',
 unique(user_id,course_id)
);
create index certificates_course_status_idx on public.course_certificates(course_id,status);
create index certificates_student_idx on public.course_certificates(user_id,status);
alter table public.course_certificate_settings enable row level security;
alter table public.course_certificates enable row level security;
revoke all on public.course_certificate_settings,public.course_certificates from public,anon,authenticated;
grant select on public.course_certificate_settings,public.course_certificates to authenticated;
grant insert,update on public.course_certificate_settings to authenticated;
create policy certificate_settings_staff_read on public.course_certificate_settings for select to authenticated using(athari_private.course_staff('certificates.manage'));
create policy certificate_settings_staff_insert on public.course_certificate_settings for insert to authenticated with check(athari_private.course_staff('certificates.manage'));
create policy certificate_settings_staff_update on public.course_certificate_settings for update to authenticated using(athari_private.course_staff('certificates.manage')) with check(athari_private.course_staff('certificates.manage'));
create policy certificates_read on public.course_certificates for select to authenticated using(user_id=(select auth.uid()) or athari_private.course_staff('certificates.manage') or athari_private.course_staff('courses.reports'));
create function athari_private.certificate_config(p_course uuid) returns public.course_certificate_settings
language plpgsql stable security definer set search_path='' as $$
declare setting public.course_certificate_settings;c public.courses;
begin
 select * into setting from public.course_certificate_settings where course_id=p_course;if found then return setting;end if;
 select * into c from public.courses where id=p_course;
 setting.course_id:=p_course;setting.enabled:=c.certificate_policy<>'none';setting.require_completion:=true;setting.require_pass:=c.certificate_policy='pass';setting.pass_percent:=60;setting.require_approval:=c.certificate_policy='manual';setting.template:='classic';setting.approved_signature:='';return setting;
end $$;
create function athari_private.certificate_eligible(p_course uuid,p_user uuid) returns boolean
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
 return true;
end $$;
create function athari_private.guard_certificate_config() returns trigger language plpgsql security definer set search_path='' as $$
begin if new.assessment_id is not null and not exists(select 1 from public.course_assessments where id=new.assessment_id and course_id=new.course_id) then raise exception 'Assessment belongs to another course';end if;return new;end $$;
create trigger certificate_config_guard before insert or update on public.course_certificate_settings for each row execute function athari_private.guard_certificate_config();
create function public.request_course_certificate(p_course uuid) returns uuid
language plpgsql security definer set search_path='' as $$
declare cfg public.course_certificate_settings;c public.courses;uid uuid:=(select auth.uid());name text;result uuid;
begin
 if uid is null or not athari_private.certificate_eligible(p_course,uid) then raise exception 'Not eligible';end if;
 perform pg_advisory_xact_lock(hashtextextended(uid::text||p_course::text,87));
 select id into result from public.course_certificates where user_id=uid and course_id=p_course;
 if result is not null then return result;end if;
 select * into c from public.courses where id=p_course;cfg:=athari_private.certificate_config(p_course);select display_name into name from public.profiles where id=uid;
 if length(trim(coalesce(name,'')))<2 then raise exception 'Profile incomplete';end if;
 insert into public.course_certificates(user_id,course_id,student_name,course_title,status,issued_at,template,approved_signature)
 values(uid,c.id,name,c.title,case when cfg.require_approval then 'pending' else 'issued' end,case when cfg.require_approval then null else now() end,cfg.template,cfg.approved_signature) returning id into result;
 return result;
end $$;
create function public.review_course_certificate(p_id uuid,p_decision text,p_note text default '') returns void
language plpgsql security definer set search_path='' as $$
declare x public.course_certificates;
begin
 if not athari_private.course_staff('certificates.manage') or p_decision not in ('issued','revoked') or length(coalesce(p_note,''))>1000 then raise exception 'Access denied';end if;
 select * into x from public.course_certificates where id=p_id for update;if not found then raise exception 'Certificate missing';end if;
 if p_decision='issued' then
  if x.status<>'pending' or not athari_private.certificate_eligible(x.course_id,x.user_id) then raise exception 'Not eligible';end if;
  update public.course_certificates set status='issued',issued_at=now(),approved_by=(select auth.uid()) where id=x.id;
 else
  if x.status not in ('issued','pending') then raise exception 'Certificate already revoked';end if;
  update public.course_certificates set status='revoked',revoked_at=now(),revoked_by=(select auth.uid()),revocation_note=coalesce(p_note,'') where id=x.id;
 end if;
 insert into public.user_notifications(user_id,event_key,notification_type,title,body,href) values(x.user_id,'certificate:'||x.id||':'||p_decision,'certificate',case when p_decision='issued' then 'صدرت شهادتك العلمية' else 'أُلغيت شهادتك العلمية' end,left(x.course_title,500),'/account/certificates') on conflict(user_id,event_key) do nothing;
end $$;
create function public.student_certificate_eligibility() returns table(course_id uuid,course_slug text,course_title text,eligible boolean,enabled boolean)
language sql stable security definer set search_path='' as $$
select c.id,c.slug,c.title,athari_private.certificate_eligible(c.id,(select auth.uid())),(athari_private.certificate_config(c.id)).enabled
from public.course_enrollments e join public.courses c on c.id=e.course_id where e.user_id=(select auth.uid())
$$;
create function public.verify_course_certificate(p_code uuid) returns table(certificate_number bigint,student_name text,course_title text,status text,issued_at timestamptz,revoked_at timestamptz)
language sql stable security definer set search_path='' as $$
select x.certificate_number,x.student_name,x.course_title,x.status,x.issued_at,x.revoked_at from public.course_certificates x where x.verification_code=p_code and x.status in ('issued','revoked') and x.issued_at is not null
$$;
revoke all on function athari_private.certificate_config(uuid),athari_private.certificate_eligible(uuid,uuid),athari_private.guard_certificate_config() from public,anon,authenticated;
revoke all on function public.request_course_certificate(uuid),public.review_course_certificate(uuid,text,text),public.student_certificate_eligibility(),public.verify_course_certificate(uuid) from public,anon,authenticated;
grant execute on function public.request_course_certificate(uuid),public.review_course_certificate(uuid,text,text),public.student_certificate_eligibility() to authenticated;
grant execute on function public.verify_course_certificate(uuid) to anon,authenticated;
create trigger certificate_settings_audit after insert or update on public.course_certificate_settings for each row execute function athari_private.audit_change();
create trigger certificates_audit after insert or update on public.course_certificates for each row execute function athari_private.audit_change();
