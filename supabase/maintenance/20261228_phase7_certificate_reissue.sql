-- Retain revocation history while allowing explicitly authorized replacement certificates.
alter table public.course_certificates add column reissued_from uuid references public.course_certificates(id);
alter table public.course_certificates drop constraint course_certificates_user_id_course_id_key;
create unique index certificate_one_current on public.course_certificates(user_id,course_id) where status in ('pending','issued');
create index certificates_reissue_idx on public.course_certificates(reissued_from);
create function public.reissue_course_certificate(p_id uuid) returns uuid
language plpgsql security definer set search_path='' as $$
declare x public.course_certificates;cfg public.course_certificate_settings;rid uuid;c public.courses;name text;
begin
 if not athari_private.course_staff('certificates.manage') then raise exception 'Access denied';end if;
 select * into x from public.course_certificates where id=p_id and status='revoked' and issued_at is not null for update;
 if not found or not athari_private.certificate_eligible(x.course_id,x.user_id) then raise exception 'Not eligible for reissue';end if;
 if exists(select 1 from public.course_certificates where user_id=x.user_id and course_id=x.course_id and status in ('pending','issued')) then raise exception 'Current certificate exists';end if;
 cfg:=athari_private.certificate_config(x.course_id);select * into c from public.courses where id=x.course_id;select display_name into name from public.profiles where id=x.user_id;
 insert into public.course_certificates(user_id,course_id,student_name,course_title,status,issued_at,approved_by,template,approved_signature,reissued_from)
 values(x.user_id,x.course_id,name,c.title,'issued',now(),(select auth.uid()),cfg.template,cfg.approved_signature,x.id) returning id into rid;
 insert into public.user_notifications(user_id,event_key,notification_type,title,body,href) values(x.user_id,'certificate:'||rid||':issued','certificate','أُعيد إصدار شهادتك العلمية',left(c.title,500),'/account/certificates') on conflict(user_id,event_key) do nothing;
 return rid;
end $$;
revoke all on function public.reissue_course_certificate(uuid) from public,anon,authenticated;
grant execute on function public.reissue_course_certificate(uuid) to authenticated;
CREATE OR REPLACE FUNCTION public.request_course_certificate(p_course uuid)
 RETURNS uuid
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare cfg public.course_certificate_settings;c public.courses;uid uuid:=(select auth.uid());name text;result uuid;
begin
 if uid is null or not athari_private.certificate_eligible(p_course,uid) then raise exception 'Not eligible';end if;
 perform pg_advisory_xact_lock(hashtextextended(uid::text||p_course::text,87));
 select id into result from public.course_certificates where user_id=uid and course_id=p_course order by (status in ('pending','issued')) desc,requested_at desc limit 1;
 if result is not null then return result;end if;
 select * into c from public.courses where id=p_course;cfg:=athari_private.certificate_config(p_course);select display_name into name from public.profiles where id=uid;
 if length(trim(coalesce(name,'')))<2 then raise exception 'Profile incomplete';end if;
 insert into public.course_certificates(user_id,course_id,student_name,course_title,status,issued_at,template,approved_signature)
 values(uid,c.id,name,c.title,case when cfg.require_approval then 'pending' else 'issued' end,case when cfg.require_approval then null else now() end,cfg.template,cfg.approved_signature) returning id into result;
 if not cfg.require_approval then insert into public.user_notifications(user_id,event_key,notification_type,title,body,href) values(uid,'certificate:'||result||':issued','certificate','صدرت شهادتك العلمية',left(c.title,500),'/account/certificates') on conflict(user_id,event_key) do nothing;end if;
 return result;
end $function$;
