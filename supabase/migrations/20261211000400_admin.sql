begin;
-- Atomic content editor: invoker privileges preserve all existing RLS and triggers.
create function public.admin_save_content(p_id uuid,p_kind public.content_kind,p_data jsonb,p_detail jsonb,p_publish boolean,p_tags uuid[]) returns uuid language plpgsql security invoker set search_path='' as $$
declare cid uuid; a uuid; old_status public.content_status;
begin
 if not athari_private.is_admin() then raise exception 'Access denied'; end if;
 if p_id is null then
 insert into public.content_items(kind,title,slug,summary,description,speaker,category_id,cover_id,allow_download) values(p_kind,p_data->>'title',p_data->>'slug',coalesce(p_data->>'summary',''),coalesce(p_data->>'description',''),p_data->>'speaker',nullif(p_data->>'category_id','')::uuid,nullif(p_data->>'cover_id','')::uuid,coalesce((p_data->>'allow_download')::boolean,false)) returning id into cid;
 else
 select status into old_status from public.content_items where id=p_id and kind=p_kind and deleted_at is null and athari_private.can_edit(created_by) for update;
 if not found then raise exception 'Access denied'; end if;
 update public.content_items set status='Draft',title=p_data->>'title',slug=p_data->>'slug',summary=coalesce(p_data->>'summary',''),description=coalesce(p_data->>'description',''),speaker=p_data->>'speaker',category_id=nullif(p_data->>'category_id','')::uuid,cover_id=nullif(p_data->>'cover_id','')::uuid,allow_download=coalesce((p_data->>'allow_download')::boolean,false) where id=p_id returning id into cid;
 end if;
 a:=nullif(p_detail->>'asset_id','')::uuid;
 if a is null and p_id is not null and (case p_kind
  when 'audio' then exists(select 1 from public.audio_lessons where content_id=cid)
  when 'video' then exists(select 1 from public.video_lessons where content_id=cid)
  when 'clip' then exists(select 1 from public.daawa_clips where content_id=cid)
  when 'book' then exists(select 1 from public.books where content_id=cid)
  else false end) then raise exception 'Select the existing file or a replacement'; end if;
 if a is not null and not exists(select 1 from public.media_assets where id=a and status='Ready' and (case p_kind when 'audio' then mime_type like 'audio/%' when 'video' then mime_type like 'video/%' when 'clip' then mime_type like 'video/%' when 'book' then mime_type='application/pdf' else false end)) then raise exception 'Invalid media'; end if;
 case p_kind
 when 'audio' then if a is not null then insert into public.audio_lessons(content_id,asset_id,recorded_on) values(cid,a,nullif(p_detail->>'recorded_on','')::date) on conflict(content_id) do update set asset_id=excluded.asset_id,recorded_on=excluded.recorded_on; end if;
 when 'video' then if a is not null then insert into public.video_lessons(content_id,asset_id,recorded_on,quality) values(cid,a,nullif(p_detail->>'recorded_on','')::date,p_detail->>'quality') on conflict(content_id) do update set asset_id=excluded.asset_id,recorded_on=excluded.recorded_on,quality=excluded.quality; end if;
 when 'clip' then if a is not null then insert into public.daawa_clips(content_id,asset_id) values(cid,a) on conflict(content_id) do update set asset_id=excluded.asset_id; end if;
 when 'book' then if a is not null then insert into public.books(content_id,asset_id,author,editor,publisher,page_count,issued_on) values(cid,a,p_detail->>'author',p_detail->>'editor',p_detail->>'publisher',nullif(p_detail->>'page_count','')::int,nullif(p_detail->>'issued_on','')::date) on conflict(content_id) do update set asset_id=excluded.asset_id,author=excluded.author,editor=excluded.editor,publisher=excluded.publisher,page_count=excluded.page_count,issued_on=excluded.issued_on; end if;
 when 'transcript' then insert into public.transcripts(content_id,body,related_content_id) values(cid,p_detail->>'body',nullif(p_detail->>'related_content_id','')::uuid) on conflict(content_id) do update set body=excluded.body,related_content_id=excluded.related_content_id;
 when 'fatwa' then insert into public.fatwas(content_id,question,answer,source,reference,issued_on,attachment_id) values(cid,p_detail->>'question',p_detail->>'answer',p_detail->>'source',p_detail->>'reference',nullif(p_detail->>'issued_on','')::date,nullif(p_detail->>'attachment_id','')::uuid) on conflict(content_id) do update set question=excluded.question,answer=excluded.answer,source=excluded.source,reference=excluded.reference,issued_on=excluded.issued_on,attachment_id=excluded.attachment_id;
 end case;
 delete from public.content_tags where content_id=cid and not(tag_id=any(coalesce(p_tags,'{}'::uuid[])));
 insert into public.content_tags(content_id,tag_id) select cid,x from unnest(coalesce(p_tags,'{}'::uuid[])) x on conflict do nothing;
 if p_publish then update public.content_items set status='Published' where id=cid; end if;
 return cid;
end $$;
revoke all on function public.admin_save_content(uuid,public.content_kind,jsonb,jsonb,boolean,uuid[]) from public,anon;
grant execute on function public.admin_save_content(uuid,public.content_kind,jsonb,jsonb,boolean,uuid[]) to authenticated;
-- Owner-only assignment to an existing confirmed account. Never accepts an arbitrary role.
create function public.admin_publisher(p_email text,p_active boolean) returns void language plpgsql security definer set search_path='' as $$
declare uid uuid;
begin
 if not athari_private.is_owner() then raise exception 'Access denied'; end if;
 select id into strict uid from auth.users where lower(email)=lower(trim(p_email)) and email_confirmed_at is not null;
 if exists(select 1 from public.user_roles where user_id=uid and role='OWNER') then raise exception 'Owner protected'; end if;
 insert into public.user_roles(user_id,role,active) values(uid,'PUBLISHER',p_active) on conflict(user_id) do update set active=excluded.active;
end $$;
revoke all on function public.admin_publisher(text,boolean) from public,anon;
grant execute on function public.admin_publisher(text,boolean) to authenticated;
create function public.admin_accounts() returns table(id uuid,email text,display_name text,phone text,country text,role public.admin_role,active boolean,last_sign_in_at timestamptz) language plpgsql stable security definer set search_path='' as $$
begin
 if not athari_private.is_owner() then raise exception 'Access denied'; end if;
 return query select u.id,u.email::text,p.display_name,p.phone,p.country,r.role,r.active,u.last_sign_in_at from auth.users u join public.profiles p on p.id=u.id left join public.user_roles r on r.user_id=u.id order by u.created_at desc limit 200;
end $$;
revoke all on function public.admin_accounts() from public,anon;
grant execute on function public.admin_accounts() to authenticated;
notify pgrst,'reload schema';
commit;
