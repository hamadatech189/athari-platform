-- Non-destructive addition for direct administrative accounts.
-- No invite links or plain-text password columns; Supabase Auth owns password hashing.
begin;
create table if not exists public.admin_staff_accounts (
 user_id uuid primary key references auth.users(id) on delete cascade,
 username text not null unique
   check(username=lower(username) and username ~ '^[a-z][a-z0-9._-]{2,31}$'),
 must_change_password boolean not null default true,
 created_by uuid references public.profiles(id) on delete set null,
 created_at timestamptz not null default now()
);
alter table public.admin_staff_accounts enable row level security;
revoke all on public.admin_staff_accounts from public,anon,authenticated;
grant select on public.admin_staff_accounts to authenticated;
grant select,insert,update,delete on public.admin_staff_accounts to service_role;
do $$
begin
 if not exists (select 1 from pg_policies where schemaname='public'
   and tablename='admin_staff_accounts' and policyname='staff_read_own') then
  create policy staff_read_own on public.admin_staff_accounts for select
  to authenticated using (user_id=(select auth.uid()));
 end if;
end $$;
insert into public.admin_permissions(permission_key,label,group_name)
values ('community.manage','إدارة التعليقات والبلاغات','التواصل')
on conflict(permission_key) do nothing;
insert into public.admin_roles(slug,name,description,is_system,assignable,active)
values
 ('editor','محرر','إضافة وتعديل المواد العلمية ضمن الصلاحيات',true,true,true),
 ('moderator','مشرف مراجعة','متابعة التعليقات والبلاغات والأسئلة الشرعية',true,true,true)
on conflict(slug) do nothing;
with grants(slug,permission_key) as (values
 ('editor','dashboard.view'),('editor','content.view'),('editor','content.create'),
 ('editor','content.edit_own'),('editor','content.manage.audio'),
 ('editor','content.manage.video'),('editor','content.manage.book'),
 ('editor','content.manage.fatwa'),
 ('moderator','dashboard.view'),('moderator','content.view'),
 ('moderator','community.manage'),('moderator','fatwa_inbox.manage')
)
insert into public.admin_role_permissions(role_id,permission_key)
select r.id,g.permission_key from grants g
join public.admin_roles r on r.slug=g.slug
join public.admin_permissions p on p.permission_key=g.permission_key
on conflict do nothing;
notify pgrst,'reload schema';
commit;
