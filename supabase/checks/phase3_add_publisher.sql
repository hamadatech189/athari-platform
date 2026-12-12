-- Create/confirm the account in Supabase Auth first. Run as postgres only.
-- This is a temporary manual provisioning process until Phase 5.
begin;
do $$
declare target uuid;
begin
 select id into strict target from auth.users where lower(email)=lower('REPLACE_PUBLISHER_EMAIL') and email_confirmed_at is not null;
 insert into public.user_roles(user_id,role,active) values(target,'PUBLISHER',true);
end $$;
commit;
