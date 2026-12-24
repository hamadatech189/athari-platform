-- Queue Web Push deliveries for the same in-app events already generated in Phase 14.
-- The queue is private to the server/Edge Function; end users cannot read or write it.
begin;

create table if not exists public.push_delivery_queue (
 id uuid primary key default gen_random_uuid(),
 notification_id uuid not null references public.user_notifications(id) on delete cascade,
 user_id uuid not null references public.profiles(id) on delete cascade,
 status text not null default 'pending' check(status in ('pending','processing','sent','failed')),
 attempts integer not null default 0 check(attempts>=0),
 next_attempt_at timestamptz not null default now(),
 locked_at timestamptz,
 last_error text,
 created_at timestamptz not null default now(),
 sent_at timestamptz,
 unique(notification_id)
);
create index if not exists push_delivery_queue_due_idx
 on public.push_delivery_queue(next_attempt_at,created_at) where status in ('pending','failed');
alter table public.push_delivery_queue enable row level security;
revoke all on public.push_delivery_queue from public,anon,authenticated,service_role;
-- service_role bypasses RLS but still needs explicit grants.
grant select,insert,update,delete on public.push_delivery_queue to service_role;

create or replace function public.claim_push_delivery_jobs(p_limit integer default 50)
returns table(id uuid,notification_id uuid,user_id uuid)
language plpgsql security definer set search_path='' as $$
begin
 if auth.role()<>'service_role' then raise exception 'Service role required'; end if;
 return query
 with candidates as (
  select q.id from public.push_delivery_queue q
  where ((q.status in ('pending','failed') and q.next_attempt_at<=now())
     or (q.status='processing' and q.locked_at<now()-interval '10 minutes'))
    and q.attempts<8
  order by q.created_at
  for update skip locked
  limit greatest(1,least(coalesce(p_limit,50),100))
 ), claimed as (
  update public.push_delivery_queue q set status='processing',locked_at=now(),attempts=q.attempts+1
  from candidates c where q.id=c.id
  returning q.id,q.notification_id,q.user_id
 )
 select claimed.id,claimed.notification_id,claimed.user_id from claimed;
end $$;

create or replace function public.finish_push_delivery_job(p_job uuid,p_status text,p_error text default null)
returns void language plpgsql security definer set search_path='' as $$
begin
 if auth.role()<>'service_role' then raise exception 'Service role required'; end if;
 if p_status not in ('sent','failed') then raise exception 'Invalid status'; end if;
 update public.push_delivery_queue set status=p_status,locked_at=null,
  sent_at=case when p_status='sent' then now() else sent_at end,
  last_error=left(coalesce(p_error,''),500)
 where id=p_job and status='processing';
end $$;

create or replace function public.retry_push_delivery_job(p_job uuid,p_error text)
returns void language plpgsql security definer set search_path='' as $$
begin
 if auth.role()<>'service_role' then raise exception 'Service role required'; end if;
 update public.push_delivery_queue set
  status=case when attempts>=8 then 'failed' else 'pending' end,
  locked_at=null,
  next_attempt_at=now()+make_interval(secs=>least(3600,30*power(2,least(attempts,7))::integer)),
  last_error=left(coalesce(p_error,''),500)
 where id=p_job and status='processing';
end $$;
revoke all on function public.claim_push_delivery_jobs(integer) from public,anon,authenticated;
revoke all on function public.finish_push_delivery_job(uuid,text,text) from public,anon,authenticated;
revoke all on function public.retry_push_delivery_job(uuid,text) from public,anon,authenticated;
grant execute on function public.claim_push_delivery_jobs(integer) to service_role;
grant execute on function public.finish_push_delivery_job(uuid,text,text) to service_role;
grant execute on function public.retry_push_delivery_job(uuid,text) to service_role;

create or replace function athari_private.enqueue_web_push_for_notification()
returns trigger language plpgsql security definer set search_path='' as $$
begin
 insert into public.push_delivery_queue(notification_id,user_id)
 values(new.id,new.user_id)
 on conflict(notification_id) do nothing;
 return new;
end $$;
drop trigger if exists enqueue_web_push_for_notification on public.user_notifications;
create trigger enqueue_web_push_for_notification
 after insert on public.user_notifications
 for each row execute function athari_private.enqueue_web_push_for_notification();
revoke all on function athari_private.enqueue_web_push_for_notification() from public,anon,authenticated;

notify pgrst,'reload schema';
commit;
