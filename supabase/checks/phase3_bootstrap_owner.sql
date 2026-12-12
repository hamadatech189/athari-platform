-- Replace the email below with the already-confirmed owner account email. Run as postgres only.
begin;
do $$
declare target uuid;
begin
 select id into strict target from auth.users where lower(email)=lower('hamadatech189@gmail.com') and email_confirmed_at is not null;
 insert into public.user_roles(user_id,role,active) values(target,'OWNER',true);
end $$;
commit;
