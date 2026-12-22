-- Prepared migration: do not apply to production before backup and staged verification.
alter table public.profiles add column if not exists avatar_path text;
insert into storage.buckets (id,name,public,file_size_limit,allowed_mime_types)
values ('student-avatars','student-avatars',false,2097152,array['image/jpeg','image/png','image/webp'])
on conflict (id) do update set public=false,file_size_limit=2097152,allowed_mime_types=array['image/jpeg','image/png','image/webp'];
-- Avatar objects are stored at <auth.uid()>/avatar and never made public.
create policy "student_avatar_select_own" on storage.objects for select to authenticated
using (bucket_id='student-avatars' and (storage.foldername(name))[1]=(select auth.uid())::text);
create policy "student_avatar_insert_own" on storage.objects for insert to authenticated
with check (bucket_id='student-avatars' and name=(select auth.uid())::text||'/avatar');
create policy "student_avatar_update_own" on storage.objects for update to authenticated
using (bucket_id='student-avatars' and name=(select auth.uid())::text||'/avatar')
with check (bucket_id='student-avatars' and name=(select auth.uid())::text||'/avatar');
create policy "student_avatar_delete_own" on storage.objects for delete to authenticated
using (bucket_id='student-avatars' and name=(select auth.uid())::text||'/avatar');
