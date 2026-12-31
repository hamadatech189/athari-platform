-- Reporting and notification improvements without changing existing records.
begin;
alter table public.announcements add column announcement_type text not null default 'general' check(announcement_type in ('general','course','exam','urgent','maintenance'));
alter table public.announcements add column dismissible boolean not null default true;
alter table public.announcements add column archived_at timestamptz;
create index announcements_show_idx on public.announcements(display_order,starts_at,ends_at) where is_active and archived_at is null;
create function public.active_announcements_v2() returns table(id uuid,title text,body text,target_url text,background_color text,text_color text,announcement_type text,dismissible boolean)
language sql stable security definer set search_path='' as $$
select a.id,a.title,a.body,a.target_url,a.background_color,a.text_color,a.announcement_type,a.dismissible from public.announcements a where a.is_active and a.archived_at is null and (a.starts_at is null or a.starts_at<=now()) and (a.ends_at is null or a.ends_at>now()) order by a.display_order,a.created_at desc limit 15
$$;
create or replace function public.active_announcements() returns table(id uuid,title text,body text,target_url text,background_color text,text_color text)
language sql stable security definer set search_path='' as $$
select v.id,v.title,v.body,v.target_url,v.background_color,v.text_color from public.active_announcements_v2() v
$$;
revoke all on function public.active_announcements_v2() from public,anon,authenticated;grant execute on function public.active_announcements_v2() to anon,authenticated;
create function public.exam_report(p_exam uuid default null,p_course uuid default null,p_start timestamptz default null,p_end timestamptz default null,p_offset int default 0,p_limit int default 50)
returns table(id uuid,title text,course_id uuid,status text,attempts bigint,submitted bigint,review_pending bigint,passed bigint,mean_percent numeric,minimum numeric,maximum numeric,pass_rate numeric,mean_minutes numeric,total_count bigint)
language sql stable security definer set search_path='' as $$
 select a.id,a.title,a.course_id,a.status,coalesce(x.n,0),coalesce(x.submitted,0),coalesce(x.pending,0),coalesce(x.passed,0),round(x.mean_percent,2),x.minimum,x.maximum,round(100.0*x.passed/nullif(x.graded,0),2),round(x.mean_minutes,2),count(*) over()
 from public.course_assessments a left join lateral(select count(*) n,count(*) filter(where t.submitted_at is not null) submitted,count(*) filter(where t.status='pending_review') pending,count(*)filter(where t.passed) passed,count(*)filter(where t.passed is not null) graded,avg(t.percent) mean_percent,min(t.percent) minimum,max(t.percent) maximum,avg(extract(epoch from (t.submitted_at-t.started_at))/60) mean_minutes from public.assessment_attempts t where t.assessment_id=a.id and (p_start is null or t.started_at>=p_start) and (p_end is null or t.started_at<p_end)) x on true
 where (athari_private.course_staff('assessments.manage') or athari_private.course_staff('courses.reports')) and (p_exam is null or a.id=p_exam) and (p_course is null or a.course_id=p_course) order by a.created_at desc,a.id offset greatest(p_offset,0) limit least(greatest(p_limit,1),200)
$$;
create function public.exam_question_report(p_exam uuid) returns table(question_id uuid,prompt text,question_position integer,points numeric,answered bigint,scored bigint,mean_percent numeric,full_credit bigint)
language sql stable security definer set search_path='' as $$
 select q.id,q.prompt,q.position,q.points,count(a.answer) filter(where a.answer is not null),count(a.score),round(avg(a.score/q.points)*100,2),count(*)filter(where a.score=q.points) from public.assessment_questions q left join public.assessment_answers a on a.question_id=q.id left join public.assessment_attempts t on t.id=a.attempt_id where q.assessment_id=p_exam and athari_private.course_staff('assessments.manage') and (t.id is null or t.status<>'in_progress') group by q.id order by q.position
$$;
create function public.education_certificate_report(p_course uuid default null,p_exam uuid default null,p_status text default null,p_offset int default 0,p_limit int default 50)
returns table(id uuid,certificate_number bigint,student_name text,course_title text,status text,issued_at timestamptz,total_count bigint)
language sql stable security definer set search_path='' as $$
select c.id,c.certificate_number,c.student_name,c.course_title,c.status,c.issued_at,count(*) over() from public.course_certificates c where (athari_private.course_staff('certificates.manage') or athari_private.course_staff('courses.reports')) and (p_course is null or c.course_id=p_course) and (p_exam is null or c.assessment_id=p_exam) and (p_status is null or c.status=p_status) order by c.requested_at desc,c.id offset greatest(p_offset,0) limit least(greatest(p_limit,1),200)
$$;
create function public.education_notice_report(p_days int default 30) returns table(notification_type text,total bigint,unread bigint)
language sql stable security definer set search_path='' as $$
select n.notification_type,count(*),count(*)filter(where n.read_at is null) from public.user_notifications n where athari_private.course_staff('courses.reports') and n.created_at>=now()-make_interval(days=>least(greatest(p_days,1),366)) and n.notification_type in ('course','assessment','certificate') group by n.notification_type
$$;
revoke all on function public.exam_report(uuid,uuid,timestamptz,timestamptz,int,int),public.exam_question_report(uuid),public.education_certificate_report(uuid,uuid,text,int,int),public.education_notice_report(int) from public,anon,authenticated;
grant execute on function public.exam_report(uuid,uuid,timestamptz,timestamptz,int,int),public.exam_question_report(uuid),public.education_certificate_report(uuid,uuid,text,int,int),public.education_notice_report(int) to authenticated;
CREATE OR REPLACE FUNCTION athari_private.dispatch_education_notifications()
 RETURNS bigint
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare n bigint:=0;part bigint;
begin
 if not pg_try_advisory_xact_lock(879122) then return 0;end if;
 insert into public.user_notifications(user_id,event_key,notification_type,title,body,href)
 select e.user_id,'lesson:'||l.id||':available','course','نُشر درس جديد في الدورة',left(c.title||' — '||l.title,500),'/courses/'||c.slug||'/learn'
 from public.course_lessons l join public.course_sections s on s.id=l.section_id join public.courses c on c.id=l.course_id
 join public.course_enrollments e on e.course_id=c.id and e.status='active' join public.profiles p on p.id=e.user_id and not p.account_suspended
 left join public.notification_preferences np on np.user_id=e.user_id
 where l.published and s.published and c.status='ongoing' and l.published_at is not null and coalesce(np.course_updates,true) and not exists(select 1 from public.site_settings st where st.key='education_defaults' and st.value->>'notifications_enabled'='false')
 and greatest(l.published_at,coalesce(l.available_at,l.published_at),coalesce(s.available_at,l.published_at),coalesce(c.starts_at,l.published_at))<=now()
 and e.approved_at<=greatest(l.published_at,coalesce(l.available_at,l.published_at),coalesce(s.available_at,l.published_at),coalesce(c.starts_at,l.published_at))
 and not exists(select 1 from public.user_notifications un where un.user_id=e.user_id and un.event_key='lesson:'||l.id||':available')
 order by l.published_at limit 500 on conflict(user_id,event_key) do nothing;get diagnostics part=row_count;n:=n+part;


 with active_exams as (
 select a.* from public.course_assessments a left join public.courses c on c.id=a.course_id
 where a.status in ('published','scheduled') and (a.status='published' or a.published_at is not null) and (a.published_at is null or a.published_at<=now())
 and (a.hidden_at is null or a.hidden_at>now()) and (a.course_id is null or c.status in ('ongoing','completed')) and not exists(select 1 from public.site_settings st where st.key='education_defaults' and st.value->>'notifications_enabled'='false')
 ), candidates as(
 select a.id,a.title,a.starts_at,a.ends_at,a.max_attempts,a.created_at,e.user_id from active_exams a join public.course_enrollments e on e.course_id=a.course_id and e.status='active'
 where a.audience_mode='all' or exists(select 1 from public.assessment_audience au where au.assessment_id=a.id and au.user_id=e.user_id)
 union all
 select a.id,a.title,a.starts_at,a.ends_at,a.max_attempts,a.created_at,p.id from active_exams a join public.profiles p on a.course_id is null and not p.account_suspended and not exists(select 1 from public.user_roles ur where ur.user_id=p.id)
 where a.audience_mode='all' or exists(select 1 from public.assessment_audience au where au.assessment_id=a.id and au.user_id=p.id)
 ), events as(
 select a.*,v.event,v.title_text from candidates a cross join lateral(values ('published','أُضيف اختبار علمي'),('upcoming','اقترب موعد بدء الاختبار'),('open','تم فتح اختبار علمي'),('closing','اقترب انتهاء الاختبار'),('closed','انتهى الاختبار')) v(event,title_text)
 where (v.event='published' or v.event='upcoming' and a.starts_at>now() and a.starts_at<=now()+interval '24 hours') or ((a.starts_at is null or a.starts_at<=now()) and
 ((v.event='open' and (a.ends_at is null or a.ends_at>now())) or (v.event='closing' and a.ends_at>now() and a.ends_at<=now()+interval '24 hours' and (select count(*) from public.assessment_attempts x where x.assessment_id=a.id and x.user_id=a.user_id and x.status<>'in_progress')<a.max_attempts) or (v.event='closed' and a.ends_at<=now() and a.ends_at>now()-interval '1 day')))
 )
 insert into public.user_notifications(user_id,event_key,notification_type,title,body,href)
 select e.user_id,'assessment:'||e.id||':'||e.event,'assessment',e.title_text,left(e.title,500),'/account/assessments?exam='||e.id
 from events e join public.profiles p on p.id=e.user_id and not p.account_suspended left join public.notification_preferences np on np.user_id=e.user_id
 where coalesce(np.assessment_reminders,true) and not exists(select 1 from public.user_notifications n where n.user_id=e.user_id and n.event_key='assessment:'||e.id||':'||e.event)
 order by e.created_at,e.user_id limit 500 on conflict(user_id,event_key) do nothing;get diagnostics part=row_count;n:=n+part;

 insert into public.user_notifications(user_id,event_key,notification_type,title,body,href)
 select x.user_id,'assessment-result:'||x.id,'assessment','أُعلنت نتيجة الاختبار',left(a.title,500),'/account/assessments/'||x.id
 from public.assessment_attempts x join public.course_assessments a on x.assessment_id=a.id join public.profiles p on p.id=x.user_id and not p.account_suspended
 where athari_private.assessment_result_visible(x,a) and not exists(select 1 from public.user_notifications un where un.user_id=x.user_id and un.event_key='assessment-result:'||x.id)
 order by x.submitted_at limit 500 on conflict(user_id,event_key) do nothing;get diagnostics part=row_count;n:=n+part;
 return n;
end $function$;


commit;
