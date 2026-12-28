-- Optional important-email delivery is off by default and requires a configured sender.
alter table public.notification_preferences add column important_email boolean not null default false;
create table public.education_email_outbox(
 notification_id uuid primary key references public.user_notifications(id),user_id uuid not null references public.profiles(id),
 status text not null default 'pending' check(status in ('pending','processing','sent','failed','skipped')),
 attempts int not null default 0,created_at timestamptz not null default now(),claimed_at timestamptz,sent_at timestamptz,last_error text not null default ''
);
alter table public.education_email_outbox enable row level security;
revoke all on public.education_email_outbox from public,anon,authenticated;
grant select,insert,update on public.education_email_outbox to service_role;
create index education_email_queue_idx on public.education_email_outbox(status,created_at);
create function athari_private.queue_education_email() returns trigger language plpgsql security definer set search_path='' as $$
begin
 if exists(select 1 from public.site_settings s where s.key='education_defaults' and s.value->>'email_enabled'='true')
 and exists(select 1 from public.notification_preferences p where p.user_id=new.user_id and p.important_email)
 and (new.event_key like 'assessment-result:%' or new.event_key like 'certificate:%:issued' or new.event_key like 'course-request:%:accepted' or new.event_key like 'course-request:%:rejected')
 then insert into public.education_email_outbox(notification_id,user_id) values(new.id,new.user_id) on conflict do nothing;end if;
 return new;
end $$;
revoke all on function athari_private.queue_education_email() from public,anon,authenticated;
create trigger education_email_queue after insert on public.user_notifications for each row execute function athari_private.queue_education_email();
create function public.claim_education_emails(p_limit int default 20) returns table(notification_id uuid,user_id uuid,title text,href text)
language plpgsql security definer set search_path='' as $$
begin
 if not exists(select 1 from public.site_settings where key='education_defaults' and value->>'email_enabled'='true') then return;end if;
 update public.education_email_outbox set status='failed',last_error='Delivery window expired' where status in ('pending','processing') and created_at<now()-interval '20 hours';
 return query with candidates as (
  select o.notification_id from public.education_email_outbox o join public.notification_preferences p on p.user_id=o.user_id join public.profiles m on m.id=o.user_id
  where o.attempts<3 and m.account_suspended=false and p.important_email and o.created_at>=now()-interval '20 hours' and (o.status='pending' or (o.status='processing' and o.claimed_at<now()-interval '5 minutes'))
  order by o.created_at limit greatest(1,least(p_limit,50)) for update of o skip locked
 ),claimed as (
  update public.education_email_outbox o set status='processing',claimed_at=now(),attempts=o.attempts+1 from candidates c where o.notification_id=c.notification_id returning o.notification_id,o.user_id
 )
 select cl.notification_id,cl.user_id,n.title,n.href from claimed cl join public.user_notifications n on n.id=cl.notification_id;
end $$;
revoke all on function public.claim_education_emails(int) from public,anon,authenticated;
grant execute on function public.claim_education_emails(int) to service_role;
