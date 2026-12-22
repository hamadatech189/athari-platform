-- Phase 2: add region without modifying existing profile rows.
-- Apply only after backup and staging verification.
begin;
alter table public.profiles add column if not exists region text;
alter table public.profiles add column if not exists terms_accepted_at timestamptz;
create or replace function athari_private.new_profile()
returns trigger language plpgsql security definer set search_path = '' as $function$
declare n text; p text; co text; rg text; accepted timestamptz;
begin
 n := left(btrim(coalesce(new.raw_user_meta_data->>'display_name',new.raw_user_meta_data->>'full_name',new.raw_user_meta_data->>'name','')),120);
 p := coalesce(new.raw_user_meta_data->>'phone','');
 co := left(btrim(coalesce(new.raw_user_meta_data->>'country','')),80);
 rg := left(btrim(coalesce(new.raw_user_meta_data->>'region','')),100);
 accepted := case when new.raw_user_meta_data->>'accepted_terms' = 'yes' then now() else null end;
 insert into public.profiles(id,display_name,phone,country,region,terms_accepted_at)
 values(new.id,n,case when p ~ '^[+]?[0-9]{7,15}$' then p else '' end,co,rg,accepted)
 on conflict do nothing;
 return new;
end $function$;
commit;
