-- Preserve existing settings and expose only explicitly published image IDs.
insert into public.site_settings(key,value,is_public) values('education_defaults','{"watch_threshold":90,"sequential":false,"certificate_policy":"completion","exam_duration":30,"exam_attempts":1,"pass_percent":60,"result_policy":"immediate","notifications_enabled":true,"email_enabled":false}'::jsonb,true) on conflict do nothing;
CREATE OR REPLACE FUNCTION public.archive_asset(asset uuid)
 RETURNS TABLE(provider text, bucket text, object_path text, mime_type text, size_bytes bigint, duration_seconds numeric, width integer, height integer)
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
  select m.provider,m.bucket,m.object_path,m.mime_type,m.size_bytes,m.duration_seconds,m.width,m.height
  from public.media_assets m
  where m.id=asset and m.status='Ready' and (
    exists(
      select 1 from public.content_items c
      where c.status='Published' and c.deleted_at is null
        and (c.published_at is null or c.published_at<=now())
        and (
          c.cover_id=m.id
          or exists(select 1 from public.audio_lessons a where a.content_id=c.id and a.asset_id=m.id)
          or exists(select 1 from public.video_lessons v where v.content_id=c.id and v.asset_id=m.id)
          or exists(select 1 from public.books b where b.content_id=c.id and b.asset_id=m.id)
          or exists(select 1 from public.daawa_clips d where d.content_id=c.id and d.asset_id=m.id)
          or exists(select 1 from public.fatwas f where f.content_id=c.id and f.attachment_id=m.id)
          or exists(select 1 from public.transcripts t where t.content_id=c.id and (t.pdf_asset_id=m.id or t.audio_asset_id=m.id))
        )
    )
    or exists(select 1 from public.scientific_series s where s.status='Published' and s.deleted_at is null and s.cover_id=m.id)
    or exists(select 1 from public.site_settings s where s.is_public and m.mime_type in ('image/jpeg','image/png','image/webp') and ((s.key='scholar_profile' and m.id::text=s.value->>'portrait_id') or (s.key='site_identity' and m.id::text in (s.value->>'logo_id',s.value->>'hero_id',s.value->>'light_logo_id',s.value->>'dark_logo_id',s.value->>'icon_id'))))
    or exists(select 1 from public.site_settings s where s.is_public and s.key='scholar_profile' and (
      (m.mime_type in ('image/jpeg','image/png','image/webp') and jsonb_typeof(s.value->'image_ids')='array' and (s.value->'image_ids') ? m.id::text)
      or (m.mime_type='application/pdf' and jsonb_typeof(s.value->'attachment_ids')='array' and (s.value->'attachment_ids') ? m.id::text)
    ))
    or exists(select 1 from public.categories cat where cat.cover_id=m.id and m.mime_type in ('image/jpeg','image/png','image/webp'))
  );
$function$;

CREATE OR REPLACE FUNCTION public.course_member_names(p_users uuid[])
 RETURNS TABLE(id uuid, display_name text)
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
select p.id,p.display_name from public.profiles p
where cardinality(p_users)<=250 and p.id=any(p_users)
and (athari_private.course_staff('courses.enrollments') or athari_private.course_staff('courses.students') or athari_private.course_staff('courses.reports') or athari_private.course_staff('assessments.manage') or athari_private.course_staff('certificates.manage'))
and (exists(select 1 from public.course_enrollment_requests r where r.user_id=p.id or r.decided_by=p.id) or exists(select 1 from public.course_enrollments e where e.user_id=p.id))
$function$;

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

 insert into public.user_notifications(user_id,event_key,notification_type,title,body,href)
 select e.user_id,'assessment:'||a.id||':open','assessment','تم فتح اختبار في الدورة',left(a.title,500),'/account/assessments?course='||a.course_id
 from public.course_assessments a join public.courses c on c.id=a.course_id join public.course_enrollments e on e.course_id=c.id and e.status='active'
 join public.profiles p on p.id=e.user_id and not p.account_suspended left join public.notification_preferences np on np.user_id=e.user_id
 where a.status='published' and c.status in ('ongoing','completed') and (a.starts_at is null or a.starts_at<=now()) and (a.ends_at is null or a.ends_at>now()) and coalesce(np.assessment_reminders,true) and not exists(select 1 from public.site_settings st where st.key='education_defaults' and st.value->>'notifications_enabled'='false')
 and not exists(select 1 from public.user_notifications un where un.user_id=e.user_id and un.event_key='assessment:'||a.id||':open')
 order by a.created_at limit 500 on conflict(user_id,event_key) do nothing;get diagnostics part=row_count;n:=n+part;

 insert into public.user_notifications(user_id,event_key,notification_type,title,body,href)
 select e.user_id,'assessment:'||a.id||':closing','assessment','اقترب انتهاء الاختبار',left(a.title,500),'/account/assessments?course='||a.course_id
 from public.course_assessments a join public.courses c on c.id=a.course_id join public.course_enrollments e on e.course_id=c.id and e.status='active'
 join public.profiles p on p.id=e.user_id and not p.account_suspended left join public.notification_preferences np on np.user_id=e.user_id
 where a.status='published' and c.status in ('ongoing','completed') and a.ends_at>now() and a.ends_at<=now()+interval '24 hours' and (a.starts_at is null or a.starts_at<=now()) and coalesce(np.assessment_reminders,true) and not exists(select 1 from public.site_settings st where st.key='education_defaults' and st.value->>'notifications_enabled'='false')
 and ((select count(*) from public.assessment_attempts x where x.assessment_id=a.id and x.user_id=e.user_id and x.status<>'in_progress')<a.max_attempts)
 and not exists(select 1 from public.user_notifications un where un.user_id=e.user_id and un.event_key='assessment:'||a.id||':closing')
 order by a.ends_at limit 500 on conflict(user_id,event_key) do nothing;get diagnostics part=row_count;n:=n+part;

 insert into public.user_notifications(user_id,event_key,notification_type,title,body,href)
 select x.user_id,'assessment-result:'||x.id,'assessment','أُعلنت نتيجة الاختبار',left(a.title,500),'/account/assessments/'||x.id
 from public.assessment_attempts x join public.course_assessments a on x.assessment_id=a.id join public.profiles p on p.id=x.user_id and not p.account_suspended
 where athari_private.assessment_result_visible(x,a) and not exists(select 1 from public.user_notifications un where un.user_id=x.user_id and un.event_key='assessment-result:'||x.id)
 order by x.submitted_at limit 500 on conflict(user_id,event_key) do nothing;get diagnostics part=row_count;n:=n+part;
 return n;
end $function$;

CREATE OR REPLACE FUNCTION athari_private.guard_member_signup()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare settings jsonb; provider text; trusted_staff boolean;
begin
 select value into settings from public.site_settings where key='registration_settings';
 provider:=coalesce(new.raw_app_meta_data->>'provider','email');
 trusted_staff:=coalesce(new.raw_app_meta_data->>'athari_staff_provisioned','false')='true'
  and lower(coalesce(new.email,'')) like '%@staff.imam-alathri.cc';
 if trusted_staff then return new; end if;
 if lower(coalesce(new.email,'')) like '%@staff.imam-alathri.cc' then raise exception 'Reserved staff domain'; end if;
 if settings->>'enabled'='false' then raise exception 'Member registration is closed'; end if;
 if provider in ('google','facebook') and settings->>'allow_social'='false' then raise exception 'Social registration is closed'; end if;
 if (provider='google' and settings->>'allow_google'='false') or (provider='facebook' and settings->>'allow_facebook'='false') then raise exception 'Registration provider disabled';end if;
 return new;
end
$function$;
