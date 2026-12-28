-- Education event delivery: deduplicated in-app alerts and existing opt-in web push infrastructure.
alter table public.notification_preferences add column course_updates boolean not null default true;
alter table public.notification_preferences add column assessment_reminders boolean not null default true;
alter table public.course_lessons add column published_at timestamptz;
create table public.admin_notifications(
 id uuid primary key default gen_random_uuid(),event_key text unique not null,target_permission text not null references public.admin_permissions(permission_key),
 title text not null check(length(title) between 1 and 220),body text not null default '' check(length(body)<=500),
 href text not null check(href like '/%' and href not like '//%'),created_at timestamptz not null default now()
);
create table public.admin_notification_reads(
 notification_id uuid not null references public.admin_notifications(id),user_id uuid not null references public.profiles(id),read_at timestamptz not null default now(),primary key(notification_id,user_id)
);
create index admin_notification_permission_idx on public.admin_notifications(target_permission,created_at desc);
create index admin_notification_read_user_idx on public.admin_notification_reads(user_id);
alter table public.admin_notifications enable row level security;
alter table public.admin_notification_reads enable row level security;
revoke all on public.admin_notifications,public.admin_notification_reads from public,anon,authenticated;
grant select on public.admin_notifications,public.admin_notification_reads to authenticated;
grant insert,update on public.admin_notification_reads to authenticated;
create policy admin_notification_read on public.admin_notifications for select to authenticated using(athari_private.course_staff(target_permission));
create policy admin_notification_seen on public.admin_notification_reads for select to authenticated using(user_id=(select auth.uid()));
create policy admin_notification_mark on public.admin_notification_reads for insert to authenticated with check(user_id=(select auth.uid()) and exists(select 1 from public.admin_notifications n where n.id=notification_id and athari_private.course_staff(n.target_permission)));
create policy admin_notification_mark_update on public.admin_notification_reads for update to authenticated using(user_id=(select auth.uid())) with check(user_id=(select auth.uid()));
create function athari_private.admin_alert(p_key text,p_perm text,p_title text,p_body text,p_href text) returns void language sql security definer set search_path='' as $$
insert into public.admin_notifications(event_key,target_permission,title,body,href) values(p_key,p_perm,left(p_title,220),left(coalesce(p_body,''),500),p_href) on conflict(event_key) do nothing
$$;
create function athari_private.education_event() returns trigger language plpgsql security definer set search_path='' as $$
declare ct text;
begin
 case tg_table_name
 when 'profiles' then
  if tg_op='INSERT' and new.privacy_required then
   insert into public.user_notifications(user_id,event_key,notification_type,title,body,href) values(new.id,'member:welcome','system','مرحبًا بك في المنصة','تم إنشاء حسابك العلمي.','/account') on conflict(user_id,event_key) do nothing;
   perform athari_private.admin_alert('member:'||new.id,'users.view','حساب طالب جديد','','/users');
  end if;
 when 'course_enrollment_requests' then
  if tg_op='INSERT' then
   select title into ct from public.courses where id=new.course_id;
   insert into public.user_notifications(user_id,event_key,notification_type,title,body,href) values(new.user_id,'course-request:'||new.id||':pending','course','تم إرسال طلب الالتحاق',left(ct,500),'/account/courses') on conflict(user_id,event_key) do nothing;
   perform athari_private.admin_alert('enroll:'||new.id,'courses.enrollments','طلب التحاق جديد',ct,'/course-enrollments?course='||new.course_id);
  end if;
 when 'fatwa_submissions' then
  if tg_op='INSERT' then perform athari_private.admin_alert('fatwa:'||new.id,'fatwa_inbox.manage','سؤال شرعي جديد','','/fatwa-inbox');end if;
 when 'assessment_attempts' then
  if new.status='pending_review' and (tg_op='INSERT' or old.status is distinct from new.status) then
   perform athari_private.admin_alert('grading:'||new.id,'assessments.manage','محاولة تحتاج تصحيحًا يدويًا','','/assessments/attempt/'||new.id);
  end if;
 when 'course_certificates' then
  if new.status='pending' and tg_op='INSERT' then perform athari_private.admin_alert('certificate:'||new.id,'certificates.manage','شهادة بانتظار الاعتماد',new.course_title,'/certificates');end if;
 else null;
 end case;
 return new;
end $$;
create function athari_private.course_lesson_publication_time() returns trigger language plpgsql security definer set search_path='' as $$
begin
 if new.published then if tg_op='INSERT' or not old.published then new.published_at:=now();else new.published_at:=old.published_at;end if;
 else new.published_at:=null;end if;return new;
end $$;
revoke all on function athari_private.admin_alert(text,text,text,text,text),athari_private.education_event(),athari_private.course_lesson_publication_time() from public,anon,authenticated;
create trigger member_welcome_alert after insert on public.profiles for each row execute function athari_private.education_event();
create trigger course_request_alert after insert on public.course_enrollment_requests for each row execute function athari_private.education_event();
create trigger fatwa_admin_alert after insert on public.fatwa_submissions for each row execute function athari_private.education_event();
create trigger assessment_grading_alert after insert or update of status on public.assessment_attempts for each row execute function athari_private.education_event();
create trigger certificate_approval_alert after insert on public.course_certificates for each row execute function athari_private.education_event();
create trigger course_publication_timestamp before insert or update on public.course_lessons for each row execute function athari_private.course_lesson_publication_time();

-- Needed only for optional education notices; transactional decisions are sent independently.
create function athari_private.dispatch_education_notifications() returns bigint
language plpgsql security definer set search_path='' as $$
declare n bigint:=0;part bigint;
begin
 if not pg_try_advisory_xact_lock(879122) then return 0;end if;
 insert into public.user_notifications(user_id,event_key,notification_type,title,body,href)
 select e.user_id,'lesson:'||l.id||':available','course','نُشر درس جديد في الدورة',left(c.title||' — '||l.title,500),'/courses/'||c.slug||'/learn'
 from public.course_lessons l join public.course_sections s on s.id=l.section_id join public.courses c on c.id=l.course_id
 join public.course_enrollments e on e.course_id=c.id and e.status='active' join public.profiles p on p.id=e.user_id and not p.account_suspended
 left join public.notification_preferences np on np.user_id=e.user_id
 where l.published and s.published and c.status='ongoing' and l.published_at is not null and coalesce(np.course_updates,true)
 and greatest(l.published_at,coalesce(l.available_at,l.published_at),coalesce(s.available_at,l.published_at),coalesce(c.starts_at,l.published_at))<=now()
 and e.approved_at<=greatest(l.published_at,coalesce(l.available_at,l.published_at),coalesce(s.available_at,l.published_at),coalesce(c.starts_at,l.published_at))
 and not exists(select 1 from public.user_notifications un where un.user_id=e.user_id and un.event_key='lesson:'||l.id||':available')
 order by l.published_at limit 500 on conflict(user_id,event_key) do nothing;get diagnostics part=row_count;n:=n+part;

 insert into public.user_notifications(user_id,event_key,notification_type,title,body,href)
 select e.user_id,'assessment:'||a.id||':open','assessment','تم فتح اختبار في الدورة',left(a.title,500),'/account/assessments?course='||a.course_id
 from public.course_assessments a join public.courses c on c.id=a.course_id join public.course_enrollments e on e.course_id=c.id and e.status='active'
 join public.profiles p on p.id=e.user_id and not p.account_suspended left join public.notification_preferences np on np.user_id=e.user_id
 where a.status='published' and c.status in ('ongoing','completed') and (a.starts_at is null or a.starts_at<=now()) and (a.ends_at is null or a.ends_at>now()) and coalesce(np.assessment_reminders,true)
 and not exists(select 1 from public.user_notifications un where un.user_id=e.user_id and un.event_key='assessment:'||a.id||':open')
 order by a.created_at limit 500 on conflict(user_id,event_key) do nothing;get diagnostics part=row_count;n:=n+part;

 insert into public.user_notifications(user_id,event_key,notification_type,title,body,href)
 select e.user_id,'assessment:'||a.id||':closing','assessment','اقترب انتهاء الاختبار',left(a.title,500),'/account/assessments?course='||a.course_id
 from public.course_assessments a join public.courses c on c.id=a.course_id join public.course_enrollments e on e.course_id=c.id and e.status='active'
 join public.profiles p on p.id=e.user_id and not p.account_suspended left join public.notification_preferences np on np.user_id=e.user_id
 where a.status='published' and c.status in ('ongoing','completed') and a.ends_at>now() and a.ends_at<=now()+interval '24 hours' and (a.starts_at is null or a.starts_at<=now()) and coalesce(np.assessment_reminders,true)
 and ((select count(*) from public.assessment_attempts x where x.assessment_id=a.id and x.user_id=e.user_id and x.status<>'in_progress')<a.max_attempts)
 and not exists(select 1 from public.user_notifications un where un.user_id=e.user_id and un.event_key='assessment:'||a.id||':closing')
 order by a.ends_at limit 500 on conflict(user_id,event_key) do nothing;get diagnostics part=row_count;n:=n+part;

 insert into public.user_notifications(user_id,event_key,notification_type,title,body,href)
 select x.user_id,'assessment-result:'||x.id,'assessment','أُعلنت نتيجة الاختبار',left(a.title,500),'/account/assessments/'||x.id
 from public.assessment_attempts x join public.course_assessments a on x.assessment_id=a.id join public.profiles p on p.id=x.user_id and not p.account_suspended
 where athari_private.assessment_result_visible(x,a) and not exists(select 1 from public.user_notifications un where un.user_id=x.user_id and un.event_key='assessment-result:'||x.id)
 order by x.submitted_at limit 500 on conflict(user_id,event_key) do nothing;get diagnostics part=row_count;n:=n+part;
 return n;
end $$;
revoke all on function athari_private.dispatch_education_notifications() from public,anon,authenticated;
-- The scheduled job is safe even when there are no courses, and each event has an idempotency key.
select cron.schedule('athari-education-notifications','*/5 * * * *','select athari_private.dispatch_education_notifications()');
