-- Playback activity: independent sessions, server clock, unique watched coverage, no client-completed flag.
alter table public.course_lesson_progress add column watched_ranges int4multirange not null default '{}'::int4multirange;
alter table public.course_lesson_progress add column coverage_seconds int not null default 0 check(coverage_seconds>=0);
create table public.course_watch_sessions(
 id uuid primary key default gen_random_uuid(),user_id uuid not null references public.profiles(id),course_id uuid not null references public.courses(id),
 lesson_id uuid not null,foreign key(lesson_id,course_id) references public.course_lessons(id,course_id),
 started_at timestamptz not null default clock_timestamp(),last_seen timestamptz not null default clock_timestamp(),last_position int not null default 0,
 playing boolean not null default false,last_sequence int not null default 0,active boolean not null default true,ended_at timestamptz,
 counted_seconds int not null default 0 check(counted_seconds>=0),check(last_position>=0)
);
create unique index one_active_watch_per_student on public.course_watch_sessions(user_id) where active;
create index watch_lesson_student_idx on public.course_watch_sessions(lesson_id,user_id,started_at desc);
create index watch_course_student_idx on public.course_watch_sessions(course_id,user_id);
alter table public.course_watch_sessions enable row level security;
revoke all on public.course_watch_sessions from public,anon,authenticated;
grant select on public.course_watch_sessions to authenticated;
create policy watch_sessions_read on public.course_watch_sessions for select to authenticated using(user_id=(select auth.uid()) or athari_private.course_staff('courses.students') or athari_private.course_staff('courses.reports'));

create function public.start_course_watch(p_lesson uuid)
returns table(session_id uuid,position_seconds int,coverage_seconds int,completed boolean)
language plpgsql security definer set search_path='' as $$
declare l public.course_lessons; sid uuid; uid uuid:=(select auth.uid()); progress public.course_lesson_progress;
begin
 if uid is null or not athari_private.course_lesson_access(p_lesson) then raise exception 'Access denied'; end if;
 select * into l from public.course_lessons where id=p_lesson and kind in ('audio','video');
 if not found or l.duration_seconds is null then raise exception 'Media unavailable'; end if;
 -- Serialize device switches for each student.
 perform pg_advisory_xact_lock(hashtextextended(uid::text,42));
 update public.course_watch_sessions set active=false,playing=false,ended_at=clock_timestamp() where user_id=uid and active;
 insert into public.course_lesson_progress(user_id,course_id,lesson_id) values(uid,l.course_id,l.id) on conflict(user_id,lesson_id) do nothing;
 select * into progress from public.course_lesson_progress p where p.user_id=uid and p.lesson_id=l.id;
 insert into public.course_watch_sessions(user_id,course_id,lesson_id,last_position) values(uid,l.course_id,l.id,least(progress.position_seconds,l.duration_seconds)) returning id into sid;
 return query select sid,progress.position_seconds,progress.coverage_seconds,progress.completed_at is not null;
end $$;
create function public.record_course_watch(p_session uuid,p_sequence int,p_event text,p_position int)
returns table(position_seconds int,watched_seconds int,coverage_seconds int,completed boolean)
language plpgsql security definer set search_path='' as $$
declare s public.course_watch_sessions; l public.course_lessons; c public.courses; prog public.course_lesson_progress;
 uid uuid:=(select auth.uid()); now_at timestamptz:=clock_timestamp();elapsed numeric; delta int; credit int:=0; coverage int; ranges int4multirange;pos int;
begin
 if uid is null or p_sequence is null or p_sequence<1 or p_event not in ('play','heartbeat','pause','seek','end') or p_position is null or p_position<0 then raise exception 'Invalid event'; end if;
 select * into s from public.course_watch_sessions where id=p_session and user_id=uid for update;
 if not found or not athari_private.course_lesson_access(s.lesson_id) then raise exception 'Access denied'; end if;
 select * into prog from public.course_lesson_progress p where p.user_id=uid and p.lesson_id=s.lesson_id for update;
 if p_sequence<=s.last_sequence then return query select prog.position_seconds,prog.watched_seconds,prog.coverage_seconds,prog.completed_at is not null;return;end if;
 if not s.active or p_sequence<>s.last_sequence+1 then raise exception 'Invalid or expired sequence'; end if;
 select * into l from public.course_lessons where id=s.lesson_id;select * into c from public.courses where id=s.course_id;
 if p_position>l.duration_seconds+2 then raise exception 'Invalid position'; end if;
 pos:=least(p_position,l.duration_seconds);elapsed:=extract(epoch from now_at-s.last_seen);delta:=pos-s.last_position;ranges:=prog.watched_ranges;
 -- Only continuous forward playback in a short server-timed heartbeat interval counts.
 -- Seeking, pausing, disconnects and repeats cannot manufacture unique coverage.
 if s.playing and p_event in ('heartbeat','pause','end') and elapsed>0 and elapsed<=25 and delta>0 and delta<=ceil(elapsed*2.1)+2 then
  credit:=greatest(0,least(floor(elapsed)::int,25));
  if credit>0 then ranges:=ranges+int4multirange(int4range(s.last_position,pos,'[)'));end if;
 end if;
 select coalesce(sum(upper(r)-lower(r)),0)::int into coverage from unnest(ranges) r;
 update public.course_lesson_progress p set position_seconds=pos,watched_seconds=p.watched_seconds+credit,
 watched_ranges=ranges,coverage_seconds=coverage,updated_at=now_at,
 completed_at=case when coverage*100>=l.duration_seconds*c.watch_threshold then coalesce(p.completed_at,now_at) else p.completed_at end
 where p.user_id=uid and p.lesson_id=l.id returning * into prog;
 update public.course_watch_sessions set last_seen=now_at,last_position=pos,last_sequence=p_sequence,counted_seconds=counted_seconds+credit,
 playing=case when p_event='play' then true when p_event='heartbeat' then s.playing else false end,
 active=p_event<>'end',ended_at=case when p_event='end' then now_at else null end
 where id=s.id;
 return query select prog.position_seconds,prog.watched_seconds,prog.coverage_seconds,prog.completed_at is not null;
end $$;
revoke all on function public.start_course_watch(uuid),public.record_course_watch(uuid,int,text,int) from public,anon,authenticated;
grant execute on function public.start_course_watch(uuid),public.record_course_watch(uuid,int,text,int) to authenticated;
