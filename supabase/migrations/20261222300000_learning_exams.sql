-- Prepared only: stage after backup. Answers are deliberately never exposed to students.
create table if not exists public.learning_exams (
 id uuid primary key default gen_random_uuid(),
 course_id uuid not null references public.learning_courses(id) on delete cascade,
 title text not null check(char_length(title) between 2 and 200),
 passing_percent integer not null default 70 check(passing_percent between 1 and 100),
 max_attempts integer not null default 3 check(max_attempts between 1 and 20),
 status text not null default 'Draft' check(status in ('Draft','Published','Archived')),
 created_at timestamptz not null default now()
);
create table if not exists public.learning_questions (
 id uuid primary key default gen_random_uuid(),
 exam_id uuid not null references public.learning_exams(id) on delete cascade,
 position integer not null check(position between 1 and 500),
 prompt text not null check(char_length(prompt) between 3 and 2000),
 options jsonb not null check(jsonb_typeof(options)='array' and jsonb_array_length(options) between 2 and 8),
 correct_index integer not null check(correct_index between 0 and 7),
 unique(exam_id,position),
 check(correct_index < jsonb_array_length(options))
);
create table if not exists public.learning_attempts (
 id uuid primary key default gen_random_uuid(),
 user_id uuid not null references auth.users(id) on delete cascade,
 exam_id uuid not null references public.learning_exams(id) on delete cascade,
 attempt_number integer not null check(attempt_number between 1 and 20),
 score integer not null check(score between 0 and 100),
 passed boolean not null,
 submitted_at timestamptz not null default now(),
 unique(user_id,exam_id,attempt_number)
);
create index if not exists learning_questions_exam_idx on public.learning_questions(exam_id,position);
create index if not exists learning_attempts_owner_idx on public.learning_attempts(user_id,submitted_at desc);
alter table public.learning_exams enable row level security;
alter table public.learning_questions enable row level security;
alter table public.learning_attempts enable row level security;
create policy "learning_exams_public" on public.learning_exams for select to anon,authenticated using(status='Published' and exists(select 1 from public.learning_courses c where c.id=course_id and c.status='Published' and (c.published_at is null or c.published_at<=now())));
-- Question rows contain correct answers: no direct SELECT grant or RLS policy for anon/authenticated.
create policy "learning_attempts_own" on public.learning_attempts for select to authenticated using((select auth.uid())=user_id);
grant select on public.learning_exams to anon,authenticated;
grant select on public.learning_attempts to authenticated;
revoke all on public.learning_questions from anon,authenticated;
revoke insert,update,delete on public.learning_attempts from anon,authenticated;
-- Publicly callable SECURITY DEFINER functions have explicit authentication and authorization checks.
create or replace function public.learning_exam_questions(p_exam uuid)
returns table(question_id uuid,position integer,prompt text,options jsonb)
language sql security definer set search_path='' stable
as $$
 select q.id,q.position,q.prompt,q.options
 from public.learning_questions q
 join public.learning_exams e on e.id=q.exam_id
 join public.learning_courses c on c.id=e.course_id
 where e.id=p_exam and e.status='Published' and c.status='Published'
 and (c.published_at is null or c.published_at<=now())
 and auth.uid() is not null
 and exists(select 1 from public.learning_enrollments en where en.course_id=c.id and en.user_id=auth.uid())
 order by q.position limit 500
$$;
revoke all on function public.learning_exam_questions(uuid) from public,anon;
grant execute on function public.learning_exam_questions(uuid) to authenticated;
create or replace function public.learning_submit_exam(p_exam uuid,p_answers jsonb)
returns table(attempt_id uuid,score integer,passed boolean,attempt_number integer)
language plpgsql security definer set search_path='' as $$
declare v_uid uuid:=auth.uid();v_exam record;v_total int;v_correct int;v_attempt int;v_id uuid;v_score int;
begin
 if v_uid is null then raise exception 'Authentication required';end if;
 if p_answers is null or jsonb_typeof(p_answers)<>'object' or pg_catalog.length(p_answers::text)>16000 then raise exception 'Invalid answers';end if;
 select e.id,e.course_id,e.passing_percent,e.max_attempts into v_exam
 from public.learning_exams e join public.learning_courses c on c.id=e.course_id
 where e.id=p_exam and e.status='Published' and c.status='Published' and (c.published_at is null or c.published_at<=now());
 if not found then raise exception 'Exam unavailable';end if;
 if not exists(select 1 from public.learning_enrollments en where en.course_id=v_exam.course_id and en.user_id=v_uid) then raise exception 'Enrollment required';end if;
 -- Serialize attempts for the same student and exam, including concurrent requests.
 perform pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(v_uid::text||p_exam::text,0));
 select count(*)+1 into v_attempt from public.learning_attempts a where a.user_id=v_uid and a.exam_id=p_exam;
 if v_attempt>v_exam.max_attempts then raise exception 'Attempt limit reached';end if;
 select count(*),count(*) filter(where p_answers->>q.id::text=q.correct_index::text)
 into v_total,v_correct from public.learning_questions q where q.exam_id=p_exam;
 if v_total=0 then raise exception 'No questions';end if;
 if (select count(*) from jsonb_object_keys(p_answers))<>v_total then raise exception 'Answer every question';end if;
 if exists(select 1 from jsonb_object_keys(p_answers) as k(key) where not exists(select 1 from public.learning_questions q where q.exam_id=p_exam and q.id::text=k.key and (p_answers->>k.key) ~ '^[0-9]+ and (p_answers->>k.key)::int>=0 and (p_answers->>k.key)::int<jsonb_array_length(q.options))) then raise exception 'Invalid answer';end if;
 v_score:=pg_catalog.round(100.0*v_correct/v_total);
 insert into public.learning_attempts(user_id,exam_id,attempt_number,score,passed)
 values(v_uid,p_exam,v_attempt,v_score,v_score>=v_exam.passing_percent) returning id into v_id;
 return query select v_id,v_score,v_score>=v_exam.passing_percent,v_attempt;
end $$;
revoke all on function public.learning_submit_exam(uuid,jsonb) from public,anon;
grant execute on function public.learning_submit_exam(uuid,jsonb) to authenticated;
 and (p_answers->>k.key)::int>=0 and (p_answers->>k.key)::int<jsonb_array_length(q.options))) then raise exception 'Invalid answer';end if;
 v_score:=round(100.0*v_correct/v_total);
 insert into public.learning_attempts(user_id,exam_id,attempt_number,score,passed)
 values(v_uid,p_exam,v_attempt,v_score,v_score>=v_exam.passing_percent) returning id into v_id;
 return query select v_id,v_score,v_score>=v_exam.passing_percent,v_attempt;
end $$;
revoke all on function public.learning_submit_exam(uuid,jsonb) from public,anon;
grant execute on function public.learning_submit_exam(uuid,jsonb) to authenticated;
