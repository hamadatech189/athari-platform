-- Publish reviewed visitor fatwa submissions into the public archive atomically.
begin;
create or replace function public.publish_fatwa_submission(p_submission uuid,p_source text,p_reference text default null)
returns uuid language plpgsql security definer set search_path='' as $$
declare f public.fatwa_submissions%rowtype; content_id uuid; new_slug text;
begin
 if not athari_private.admin_has_permission('fatwa_inbox.manage') then raise exception 'Not authorized'; end if;
 select * into f from public.fatwa_submissions where id=p_submission for update;
 if not found then raise exception 'Submission not found'; end if;
 if length(trim(coalesce(f.answer,'')))<10 then raise exception 'A reviewed answer is required'; end if;
 if length(trim(coalesce(p_source,'')))<2 or length(trim(p_source))>300 then raise exception 'A valid source is required'; end if;
 if f.published_content_id is not null then return f.published_content_id; end if;
 new_slug:='fatwa-'||replace(f.id::text,'-','');
 insert into public.content_items(kind,title,slug,summary,description,category_id,status,created_by,published_at)
 values('fatwa',left(f.topic,500),new_slug,left(f.question,500),f.answer,f.category_id,'Published',auth.uid(),now())
 returning id into content_id;
 insert into public.fatwas(content_id,question,answer,source,reference,issued_on)
 values(content_id,f.question,f.answer,trim(p_source),nullif(trim(coalesce(p_reference,'')),''),current_date);
 update public.fatwa_submissions set status='published',answered_by=auth.uid(),
  answered_at=coalesce(answered_at,now()),published_content_id=content_id,updated_at=now()
 where id=p_submission;
 return content_id;
end $$;
revoke all on function public.publish_fatwa_submission(uuid,text,text) from public,anon;
grant execute on function public.publish_fatwa_submission(uuid,text,text) to authenticated;
notify pgrst,'reload schema';
commit;
