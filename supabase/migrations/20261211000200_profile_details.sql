begin;
alter table public.profiles add column if not exists phone text not null default '' check (phone = '' or phone ~ '^\+?[0-9]{7,15}$');
alter table public.profiles add column if not exists country text not null default '' check (length(country)<=80);
grant update(phone,country) on public.profiles to authenticated;
create or replace function athari_private.new_profile() returns trigger language plpgsql security definer set search_path='' as $$
declare n text; p text; co text;
begin
 n := left(btrim(coalesce(new.raw_user_meta_data->>'display_name',new.raw_user_meta_data->>'full_name',new.raw_user_meta_data->>'name','')),120);
 p := coalesce(new.raw_user_meta_data->>'phone','');
 co := left(btrim(coalesce(new.raw_user_meta_data->>'country','')),80);
 insert into public.profiles(id,display_name,phone,country) values(new.id,n,case when p ~ '^\+?[0-9]{7,15}$' then p else '' end,co) on conflict do nothing;
 return new;
end $$;
update public.profiles p set display_name=left(btrim(coalesce(u.raw_user_meta_data->>'display_name',u.raw_user_meta_data->>'full_name',u.raw_user_meta_data->>'name','')),120) from auth.users u where p.id=u.id and p.display_name='';
commit;
