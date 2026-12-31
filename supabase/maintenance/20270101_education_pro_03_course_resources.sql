-- Scoped education-only uploads and protected multi-resource lessons.
begin;
alter table public.media_assets add column education_only boolean not null default false;
create function athari_private.education_upload_staff() returns boolean language sql stable security definer set search_path='' as $$
 select athari_private.course_staff('courses.manage') or athari_private.course_staff('assessments.manage') or athari_private.course_staff('certificates.manage')
$$;
revoke all on function athari_private.education_upload_staff() from public,anon,authenticated;grant execute on function athari_private.education_upload_staff() to authenticated;
create policy education_media_read on public.media_assets for select to authenticated using(education_only and athari_private.education_upload_staff());
create policy education_media_insert on storage.objects for insert to authenticated with check(bucket_id='athari-direct' and athari_private.education_upload_staff() and split_part(name,'/',1)=auth.uid()::text and name ~ '^[0-9a-f-]+/education-[0-9a-f-]+\.(jpg|png|webp|pdf|mp3|m4a|wav|mp4|webm)$');
create policy education_media_staff_storage on storage.objects for select to authenticated using(bucket_id='athari-direct' and athari_private.education_upload_staff() and (split_part(name,'/',1)=auth.uid()::text and name ~ '/education-[0-9a-f-]+\.' or exists(select 1 from public.media_assets m where m.bucket=bucket_id and m.object_path=name and m.education_only)));
create function public.register_education_asset(p_path text) returns uuid language plpgsql security definer set search_path='' as $$
declare m jsonb;mime text;bytes bigint;aid uuid;
begin
 if not athari_private.education_upload_staff() or p_path is null or split_part(p_path,'/',1)<>auth.uid()::text or p_path !~ '^[0-9a-f-]+/education-[0-9a-f-]+\.(jpg|png|webp|pdf|mp3|m4a|wav|mp4|webm)$' then raise exception 'Access denied';end if;
 select metadata into m from storage.objects where bucket_id='athari-direct' and name=p_path;if not found then raise exception 'File missing';end if;
 mime:=m->>'mimetype';bytes:=(m->>'size')::bigint;
 if mime is null or mime not in ('image/jpeg','image/png','image/webp','application/pdf','audio/mpeg','audio/mp4','audio/wav','audio/x-wav','video/mp4','video/webm') or bytes is null or bytes<1 or bytes>50000000 then raise exception 'Invalid file metadata';end if;
 insert into public.media_assets(created_by,provider,bucket,object_path,mime_type,size_bytes,status,education_only) values(auth.uid(),'supabase','athari-direct',p_path,mime,bytes,'Ready',true) on conflict(provider,bucket,object_path) do nothing returning id into aid;
 if aid is null then select id into aid from public.media_assets where provider='supabase' and bucket='athari-direct' and object_path=p_path and created_by=auth.uid() and education_only and status='Ready';end if;
 if aid is null then raise exception 'Asset unavailable';end if;return aid;
end $$;
revoke all on function public.register_education_asset(text) from public,anon,authenticated;grant execute on function public.register_education_asset(text) to authenticated;
CREATE OR REPLACE FUNCTION public.archive_asset(asset uuid)
 RETURNS TABLE(provider text, bucket text, object_path text, mime_type text, size_bytes bigint, duration_seconds numeric, width integer, height integer)
 LANGUAGE sql
 STABLE SECURITY DEFINER
 SET search_path TO ''
AS $function$
  select m.provider,m.bucket,m.object_path,m.mime_type,m.size_bytes,m.duration_seconds,m.width,m.height
  from public.media_assets m
  where m.id=asset and m.status='Ready' and not m.education_only and (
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

alter table public.course_lessons add column pdf_download_allowed boolean not null default false;
create table public.course_resources(
 id uuid primary key default gen_random_uuid(),course_id uuid not null references public.courses(id),section_id uuid not null references public.course_sections(id),lesson_id uuid references public.course_lessons(id),
 asset_id uuid not null references public.media_assets(id),title text not null check(length(trim(title)) between 1 and 250),position integer not null default 1 check(position>0),published boolean not null default false,download_allowed boolean not null default false,created_at timestamptz not null default now()
);
create index course_resources_lesson_idx on public.course_resources(lesson_id,position);
create index course_resources_section_idx on public.course_resources(section_id,position);
create index course_resources_asset_idx on public.course_resources(asset_id);
alter table public.course_resources enable row level security;
revoke all on public.course_resources from public,anon,authenticated;
grant select,insert,update,delete on public.course_resources to authenticated;
create function athari_private.resource_access(r public.course_resources) returns boolean
language sql stable security definer set search_path='' as $$
 select athari_private.course_staff('courses.manage') or (r.published and athari_private.course_section_access(r.section_id) and (r.lesson_id is null or athari_private.course_lesson_access(r.lesson_id)))
$$;
revoke all on function athari_private.resource_access(public.course_resources) from public,anon,authenticated;grant execute on function athari_private.resource_access(public.course_resources) to authenticated;
create policy resources_read on public.course_resources for select to authenticated using(athari_private.resource_access(course_resources));
create policy resources_manage on public.course_resources for all to authenticated using(athari_private.course_staff('courses.manage')) with check(athari_private.course_staff('courses.manage'));
create function athari_private.guard_course_resource() returns trigger language plpgsql security definer set search_path='' as $$
begin
 if not exists(select 1 from public.course_sections s where s.id=new.section_id and s.course_id=new.course_id) or (new.lesson_id is not null and not exists(select 1 from public.course_lessons l where l.id=new.lesson_id and l.section_id=new.section_id and l.course_id=new.course_id)) or not athari_private.course_asset_valid(new.asset_id,'pdf',true) then raise exception 'Invalid resource';end if;
 return new;
end $$;
revoke all on function athari_private.guard_course_resource() from public,anon,authenticated;
create trigger guard_resource before insert or update on public.course_resources for each row execute function athari_private.guard_course_resource();
create function public.course_resource_asset(p_id uuid) returns table(provider text,bucket text,object_path text,mime_type text,download_allowed boolean,size_bytes bigint)
language sql stable security definer set search_path='' as $$
 select m.provider,m.bucket,m.object_path,m.mime_type,r.download_allowed,m.size_bytes from public.course_resources r join public.media_assets m on m.id=r.asset_id where r.id=p_id and athari_private.resource_access(r) and m.status='Ready'
$$;
create function public.course_lesson_resources(p_lesson uuid) returns table(id uuid,title text,download_allowed boolean,size_bytes bigint,scope text)
language sql stable security definer set search_path='' as $$
 select r.id,r.title,r.download_allowed,m.size_bytes,case when r.lesson_id is null then 'section' else 'lesson' end from public.course_lessons l join public.course_resources r on r.section_id=l.section_id and (r.lesson_id=l.id or r.lesson_id is null) join public.media_assets m on m.id=r.asset_id where l.id=p_lesson and athari_private.course_lesson_access(l.id) and athari_private.resource_access(r) and m.status='Ready' order by r.position,r.id
$$;
create function athari_private.resource_storage_visible(p_bucket text,p_path text) returns boolean language sql stable security definer set search_path='' as $$
 select exists(select 1 from public.course_resources r join public.media_assets m on m.id=r.asset_id where m.bucket=p_bucket and m.object_path=p_path and m.provider='supabase' and m.status='Ready' and athari_private.resource_access(r))
$$;
create policy course_resource_storage on storage.objects for select to authenticated using(bucket_id='athari-direct' and athari_private.resource_storage_visible(bucket_id,name));
create function public.public_course_syllabus(p_course uuid) returns table(section_id uuid,section_title text,section_position integer,lesson_id uuid,lesson_title text,lesson_position integer,kind text,duration_seconds integer,resource_count bigint,exam_count bigint)
language sql stable security definer set search_path='' as $$
 select s.id,s.title,s.position,l.id,l.title,l.position,l.kind,l.duration_seconds,(select count(*) from public.course_resources r where r.section_id=s.id and (r.lesson_id=l.id or r.lesson_id is null) and r.published),(select count(*) from public.course_assessments a where a.course_id=c.id and (a.lesson_id=l.id or (a.lesson_id is null and a.section_id=s.id)) and a.status in ('scheduled','published','ended') and (a.published_at is null or a.published_at<=now()) and (a.hidden_at is null or a.hidden_at>now()))
 from public.courses c join public.course_sections s on s.course_id=c.id and s.published left join public.course_lessons l on l.section_id=s.id and l.published where c.id=p_course and c.status<>'draft' order by s.position,l.position
$$;
create function public.course_catalog_cards(p_ids uuid[]) returns table(course_id uuid,section_count bigint,lesson_count bigint,active_students bigint,available_seats bigint,duration_seconds bigint)
language sql stable security definer set search_path='' as $$
 select c.id,(select count(*) from public.course_sections s where s.course_id=c.id and s.published),(select count(*) from public.course_lessons l join public.course_sections s on s.id=l.section_id where l.course_id=c.id and l.published and s.published),(select count(*) from public.course_enrollments e where e.course_id=c.id and e.status='active'),case when c.capacity is null then null else greatest(0,c.capacity-(select count(*) from public.course_enrollments e where e.course_id=c.id and e.status='active')) end,(select coalesce(sum(l.duration_seconds),0) from public.course_lessons l join public.course_sections s on s.id=l.section_id where l.course_id=c.id and l.published and s.published)
 from public.courses c where cardinality(p_ids)<=25 and c.id=any(p_ids) and c.status<>'draft'
$$;
revoke all on function public.course_resource_asset(uuid),public.course_lesson_resources(uuid),athari_private.resource_storage_visible(text,text),public.public_course_syllabus(uuid),public.course_catalog_cards(uuid[]) from public,anon,authenticated;
grant execute on function public.course_resource_asset(uuid),public.course_lesson_resources(uuid),athari_private.resource_storage_visible(text,text) to authenticated;
grant execute on function public.public_course_syllabus(uuid),public.course_catalog_cards(uuid[]) to anon,authenticated;
commit;
