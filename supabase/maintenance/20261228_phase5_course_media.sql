-- Course playback assets stay private; only explicit published course covers are public.
create function athari_private.course_asset_valid(p_asset uuid,p_kind text,p_private boolean) returns boolean
language sql stable security definer set search_path='' as $$
select p_asset is null or exists(select 1 from public.media_assets m
 where m.id=p_asset and m.status='Ready' and m.provider in ('supabase','r2')
 and (case p_kind when 'image' then m.mime_type in ('image/jpeg','image/png','image/webp') when 'pdf' then m.mime_type='application/pdf' when 'audio' then m.mime_type like 'audio/%' when 'video' then m.mime_type like 'video/%' else false end)
 and (not p_private or not exists(select 1 from public.archive_asset(m.id))))
$$;
create function athari_private.guard_course_assets() returns trigger
language plpgsql security definer set search_path='' as $$
begin
 if tg_table_name in ('courses','course_sections') then
  if not athari_private.course_asset_valid(new.cover_id,'image',false) then raise exception 'Invalid cover'; end if;
 else
  if new.media_id is not null and new.kind not in ('audio','video') then raise exception 'Invalid media type'; end if;
  if not athari_private.course_asset_valid(new.media_id,new.kind,true) or not athari_private.course_asset_valid(new.thumbnail_id,'image',false)
    or not athari_private.course_asset_valid(new.pdf_id,'pdf',true) or not athari_private.course_asset_valid(new.audio_id,'audio',true) then raise exception 'Invalid or public course asset'; end if;
 end if;
 return new;
end $$;
revoke all on function athari_private.course_asset_valid(uuid,text,boolean),athari_private.guard_course_assets() from public,anon,authenticated;
create trigger guard_course_cover before insert or update on public.courses for each row execute function athari_private.guard_course_assets();
create trigger guard_section_cover before insert or update on public.course_sections for each row execute function athari_private.guard_course_assets();
create trigger guard_lesson_assets before insert or update on public.course_lessons for each row execute function athari_private.guard_course_assets();
create function public.course_cover_asset(p_course uuid)
returns table(provider text,bucket text,object_path text,mime_type text)
language sql stable security definer set search_path='' as $$
select m.provider,m.bucket,m.object_path,m.mime_type from public.courses c join public.media_assets m on m.id=c.cover_id
where c.id=p_course and (c.status<>'draft' or athari_private.course_staff('courses.manage')) and m.status='Ready' and m.mime_type in ('image/jpeg','image/png','image/webp')
$$;
create function public.course_playback_asset(p_lesson uuid,p_kind text)
returns table(provider text,bucket text,object_path text,mime_type text)
language sql stable security definer set search_path='' as $$
select m.provider,m.bucket,m.object_path,m.mime_type from public.course_lessons l
join public.media_assets m on m.id=case p_kind when 'main' then l.media_id when 'pdf' then l.pdf_id when 'audio' then l.audio_id when 'thumbnail' then l.thumbnail_id end
where l.id=p_lesson and m.status='Ready' and m.provider in ('supabase','r2') and (athari_private.course_lesson_access(l.id) or athari_private.course_staff('courses.manage'))
$$;
create function athari_private.course_storage_visible(p_bucket text,p_path text) returns boolean
language sql stable security definer set search_path='' as $$
select exists(select 1 from public.media_assets m where m.bucket=p_bucket and m.object_path=p_path and m.status='Ready' and m.provider='supabase'
and (exists(select 1 from public.courses c where c.cover_id=m.id and (c.status<>'draft' or athari_private.course_staff('courses.manage')) and m.mime_type in ('image/jpeg','image/png','image/webp'))
 or exists(select 1 from public.course_sections s where s.cover_id=m.id and (athari_private.course_section_access(s.id) or athari_private.course_staff('courses.manage')))
 or exists(select 1 from public.course_lessons l where m.id in(l.media_id,l.pdf_id,l.audio_id,l.thumbnail_id) and (athari_private.course_lesson_access(l.id) or athari_private.course_staff('courses.manage')))))
$$;
revoke all on function public.course_cover_asset(uuid),public.course_playback_asset(uuid,text),athari_private.course_storage_visible(text,text) from public,anon,authenticated;
grant execute on function public.course_cover_asset(uuid) to anon,authenticated;
grant execute on function public.course_playback_asset(uuid,text) to authenticated;
grant execute on function athari_private.course_storage_visible(text,text) to anon,authenticated;
create policy course_direct_read on storage.objects for select to anon,authenticated using(bucket_id='athari-direct' and athari_private.course_storage_visible(bucket_id,name));
