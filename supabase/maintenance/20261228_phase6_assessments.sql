-- Reusable assessment definitions, private answer keys, server-timed attempts and audited grading.
create table public.course_assessments(
 id uuid primary key default gen_random_uuid(),course_id uuid not null references public.courses(id),
 section_id uuid references public.course_sections(id),lesson_id uuid references public.course_lessons(id),
 title text not null check(length(trim(title)) between 1 and 250),description text not null default '',instructions text not null default '',
 status text not null default 'draft' check(status in ('draft','published','archived')),is_final boolean not null default false,
 duration_minutes int not null check(duration_minutes between 1 and 360),pass_percent numeric not null default 60 check(pass_percent between 0 and 100),
 max_attempts int not null default 1 check(max_attempts between 1 and 20),shuffle_questions boolean not null default false,shuffle_choices boolean not null default false,
 starts_at timestamptz,ends_at timestamptz,allow_review boolean not null default true,
 result_policy text not null default 'immediate' check(result_policy in ('immediate','after_close','manual')),
 correct_policy text not null default 'never' check(correct_policy in ('never','after_result','after_close')),
 created_at timestamptz not null default now(),check(starts_at is null or ends_at is null or starts_at<ends_at),
 check(result_policy<>'after_close' or ends_at is not null),check(correct_policy<>'after_close' or ends_at is not null)
);
create table public.assessment_questions(
 id uuid primary key default gen_random_uuid(),assessment_id uuid not null references public.course_assessments(id),
 kind text not null check(kind in ('single','multiple','true_false','short','essay')),
 prompt text not null check(length(trim(prompt)) between 1 and 20000),points numeric not null check(points>0 and points<=10000),
 position int not null check(position>0),choices jsonb not null default '[]'::jsonb check(jsonb_typeof(choices)='array'),unique(assessment_id,position)
);
create table public.assessment_question_keys(question_id uuid primary key references public.assessment_questions(id),correct jsonb not null);
create table public.assessment_attempts(
 id uuid primary key default gen_random_uuid(),assessment_id uuid not null references public.course_assessments(id),user_id uuid not null references public.profiles(id),
 attempt_no int not null check(attempt_no>0),started_at timestamptz not null default clock_timestamp(),deadline timestamptz not null,
 submitted_at timestamptz,status text not null default 'in_progress' check(status in ('in_progress','pending_review','graded','approved')),
 question_order uuid[] not null,choice_order jsonb not null default '{}'::jsonb,
 total_points numeric not null,score numeric,percent numeric,passed boolean,approved_at timestamptz,approved_by uuid references public.profiles(id),
 unique(assessment_id,user_id,attempt_no)
);
create unique index one_open_attempt on public.assessment_attempts(assessment_id,user_id) where status='in_progress';
create index attempts_assessment_status_idx on public.assessment_attempts(assessment_id,status,deadline);
create index attempts_student_idx on public.assessment_attempts(user_id,started_at desc);
create table public.assessment_answers(
 attempt_id uuid not null references public.assessment_attempts(id),question_id uuid not null references public.assessment_questions(id),
 answer jsonb,score numeric,grader_note text not null default '',graded_by uuid references public.profiles(id),updated_at timestamptz not null default clock_timestamp(),primary key(attempt_id,question_id)
);
create index assessment_answers_question_idx on public.assessment_answers(question_id);
create table public.assessment_grade_history(
 id bigint generated always as identity primary key,attempt_id uuid not null references public.assessment_attempts(id),question_id uuid not null references public.assessment_questions(id),
 grader_id uuid not null references public.profiles(id),old_score numeric,new_score numeric not null,note text not null,created_at timestamptz not null default now()
);
create index assessment_grade_history_attempt_idx on public.assessment_grade_history(attempt_id);
create index course_assessments_course_idx on public.course_assessments(course_id);
create index course_assessments_section_idx on public.course_assessments(section_id);
create index course_assessments_lesson_idx on public.course_assessments(lesson_id);

alter table public.course_assessments enable row level security;
alter table public.assessment_questions enable row level security;
alter table public.assessment_question_keys enable row level security;
alter table public.assessment_attempts enable row level security;
alter table public.assessment_answers enable row level security;
alter table public.assessment_grade_history enable row level security;
revoke all on public.course_assessments,public.assessment_questions,public.assessment_question_keys,public.assessment_attempts,public.assessment_answers,public.assessment_grade_history from public,anon,authenticated;
grant select on public.course_assessments,public.assessment_questions,public.assessment_question_keys,public.assessment_attempts,public.assessment_answers,public.assessment_grade_history to authenticated;
grant insert,update on public.course_assessments to authenticated;
create policy assessments_admin_read on public.course_assessments for select to authenticated using(athari_private.course_staff('assessments.manage'));
create policy assessments_admin_insert on public.course_assessments for insert to authenticated with check(athari_private.course_staff('assessments.manage'));
create policy assessments_admin_update on public.course_assessments for update to authenticated using(athari_private.course_staff('assessments.manage')) with check(athari_private.course_staff('assessments.manage'));
create policy questions_admin_read on public.assessment_questions for select to authenticated using(athari_private.course_staff('assessments.manage'));
create policy keys_admin_read on public.assessment_question_keys for select to authenticated using(athari_private.course_staff('assessments.manage'));
create policy attempts_admin_read on public.assessment_attempts for select to authenticated using(athari_private.course_staff('assessments.manage') or athari_private.course_staff('courses.reports'));
create policy answers_admin_read on public.assessment_answers for select to authenticated using(athari_private.course_staff('assessments.manage'));
create policy grading_history_admin_read on public.assessment_grade_history for select to authenticated using(athari_private.course_staff('assessments.manage'));

create function athari_private.assessment_available(p_assessment uuid) returns boolean
language sql stable security definer set search_path='' as $$
select exists(select 1 from public.course_assessments a join public.courses c on c.id=a.course_id where a.id=p_assessment and a.status='published' and c.status in ('ongoing','completed','archived') and (c.starts_at is null or c.starts_at<=clock_timestamp()) and athari_private.course_member(a.course_id)
and (a.section_id is null or athari_private.course_section_access(a.section_id))
and (a.lesson_id is null or athari_private.course_lesson_access(a.lesson_id))
and (a.starts_at is null or a.starts_at<=clock_timestamp()) and (a.ends_at is null or a.ends_at>clock_timestamp()))
$$;
create function athari_private.guard_assessment_definition() returns trigger
language plpgsql security definer set search_path='' as $$
begin
 if new.section_id is not null and not exists(select 1 from public.course_sections where id=new.section_id and course_id=new.course_id) then raise exception 'Invalid section';end if;
 if new.lesson_id is not null and not exists(select 1 from public.course_lessons where id=new.lesson_id and course_id=new.course_id and (new.section_id is null or section_id=new.section_id)) then raise exception 'Invalid lesson';end if;
 if new.status='published' and not exists(select 1 from public.assessment_questions q join public.assessment_question_keys k on k.question_id=q.id where q.assessment_id=new.id) then raise exception 'Questions required';end if;
 if tg_op='UPDATE' and exists(select 1 from public.assessment_attempts where assessment_id=new.id) and
 (new.course_id,new.section_id,new.lesson_id,new.duration_minutes,new.pass_percent,new.max_attempts,new.shuffle_questions,new.shuffle_choices,new.starts_at,new.ends_at) is distinct from
 (old.course_id,old.section_id,old.lesson_id,old.duration_minutes,old.pass_percent,old.max_attempts,old.shuffle_questions,old.shuffle_choices,old.starts_at,old.ends_at) then raise exception 'Assessment settings locked after first attempt';end if;
 return new;
end $$;
create trigger guard_assessment before insert or update on public.course_assessments for each row execute function athari_private.guard_assessment_definition();

create function public.save_assessment_question(p_id uuid,p_assessment uuid,p_kind text,p_prompt text,p_points numeric,p_position int,p_choices jsonb,p_correct jsonb) returns uuid
language plpgsql security definer set search_path='' as $$
declare qid uuid; n int; distinct_ids int; keys_count int;
begin
 if not athari_private.course_staff('assessments.manage') or p_kind not in ('single','multiple','true_false','short','essay') then raise exception 'Access denied';end if;
 perform 1 from public.course_assessments where id=p_assessment for update;
 if not found or exists(select 1 from public.assessment_attempts where assessment_id=p_assessment) then raise exception 'Assessment questions locked';end if;
 if jsonb_typeof(p_choices)<>'array' or jsonb_typeof(p_correct)<>'array' or jsonb_array_length(p_choices)>20 or jsonb_array_length(p_correct)>20 then raise exception 'Invalid choices';end if;
 select count(*),count(distinct item->>'id') into n,distinct_ids from jsonb_array_elements(p_choices) item where jsonb_typeof(item)='object' and length(item->>'id') between 1 and 100 and length(item->>'label') between 1 and 1000;
 if n<>jsonb_array_length(p_choices) or n<>distinct_ids then raise exception 'Invalid choices';end if;
 keys_count:=jsonb_array_length(p_correct);
 if exists(select 1 from jsonb_array_elements(p_correct) k where jsonb_typeof(k)<>'string' or length(trim(both '"' from k::text)) not between 1 and 1000) then raise exception 'Invalid key';end if;
 if p_kind in ('single','multiple','true_false') then
  if n<2 or keys_count<1 or (p_kind<>'multiple' and keys_count<>1) or (p_kind='true_false' and n<>2) or
  keys_count<>(select count(distinct k) from jsonb_array_elements_text(p_correct) k) or exists(select 1 from jsonb_array_elements_text(p_correct) a where not exists(select 1 from jsonb_array_elements(p_choices) c where c->>'id'=a)) then raise exception 'Invalid answer key';end if;
 elsif p_kind='short' and (n<>0 or keys_count<1) then raise exception 'Short answer keys required';
 elsif p_kind='essay' and (n<>0 or keys_count<>0) then raise exception 'Essay requires manual grading';end if;
 if p_id is null then insert into public.assessment_questions(assessment_id,kind,prompt,points,position,choices) values(p_assessment,p_kind,p_prompt,p_points,p_position,p_choices) returning id into qid;
 else update public.assessment_questions set kind=p_kind,prompt=p_prompt,points=p_points,position=p_position,choices=p_choices where id=p_id and assessment_id=p_assessment returning id into qid;if qid is null then raise exception 'Invalid question';end if;end if;
 insert into public.assessment_question_keys(question_id,correct) values(qid,p_correct) on conflict(question_id) do update set correct=excluded.correct;
 return qid;
end $$;

create function athari_private.finalize_assessment(p_attempt uuid) returns void
language plpgsql security definer set search_path='' as $$
declare x public.assessment_attempts; q record; answer_value jsonb; mark numeric; needs_review boolean:=false; total numeric:=0; pct numeric; pass_mark numeric;
begin
 select * into x from public.assessment_attempts where id=p_attempt for update;
 if not found or x.status<>'in_progress' then return;end if;
 for q in select a.id,a.kind,a.points,k.correct from public.assessment_questions a join public.assessment_question_keys k on k.question_id=a.id where a.id=any(x.question_order) loop
  select answer into answer_value from public.assessment_answers where attempt_id=x.id and question_id=q.id;
  mark:=0;
  if answer_value is not null and answer_value<>'null'::jsonb then
   case q.kind
    when 'essay' then mark:=null;needs_review:=true;
    when 'multiple' then if jsonb_typeof(answer_value)='array' and answer_value @> q.correct and q.correct @> answer_value then mark:=q.points;end if;
    when 'short' then if exists(select 1 from jsonb_array_elements_text(q.correct) k where lower(btrim(k))=lower(btrim(answer_value#>>'{}'))) then mark:=q.points;end if;
    else if q.correct->0=answer_value then mark:=q.points;end if;
   end case;
  end if;
  insert into public.assessment_answers(attempt_id,question_id,answer,score) values(x.id,q.id,answer_value,mark)
  on conflict(attempt_id,question_id) do update set score=excluded.score,updated_at=clock_timestamp();
  total:=total+coalesce(mark,0);
 end loop;
 pct:=round(total*100/nullif(x.total_points,0),2);select pass_percent into pass_mark from public.course_assessments where id=x.assessment_id;
 update public.assessment_attempts set submitted_at=least(clock_timestamp(),x.deadline),status=case when needs_review then 'pending_review' else 'graded' end,score=total,percent=pct,passed=case when needs_review then null else pct>=pass_mark end where id=x.id;
end $$;
create function athari_private.assessment_result_visible(x public.assessment_attempts,a public.course_assessments) returns boolean
language sql stable set search_path='' as $$
select x.status in ('graded','approved') and (a.result_policy='immediate' or (a.result_policy='after_close' and a.ends_at<=clock_timestamp()) or (a.result_policy='manual' and x.approved_at is not null))
$$;
create function public.start_assessment(p_assessment uuid) returns uuid
language plpgsql security definer set search_path='' as $$
declare a public.course_assessments;x public.assessment_attempts;uid uuid:=(select auth.uid());ids uuid[];ordered jsonb;total numeric;num int;rid uuid;now_at timestamptz:=clock_timestamp();
begin
 if uid is null or not athari_private.assessment_available(p_assessment) then raise exception 'Assessment unavailable';end if;
 perform pg_advisory_xact_lock(hashtextextended(uid::text||p_assessment::text,33));
 select * into a from public.course_assessments where id=p_assessment for share;
 select * into x from public.assessment_attempts where assessment_id=p_assessment and user_id=uid and status='in_progress' for update;
 if found then if x.deadline>now_at then return x.id;else perform athari_private.finalize_assessment(x.id);end if;end if;
 select count(*)+1 into num from public.assessment_attempts where assessment_id=p_assessment and user_id=uid;
 if num>a.max_attempts then raise exception 'No attempts remaining';end if;
 select array_agg(q.id order by case when a.shuffle_questions then random() else q.position::double precision end),sum(q.points) into ids,total from public.assessment_questions q join public.assessment_question_keys k on k.question_id=q.id where q.assessment_id=a.id;
 if ids is null or total<=0 then raise exception 'No questions';end if;
 select coalesce(jsonb_object_agg(q.id::text,(select coalesce(jsonb_agg(choice order by case when a.shuffle_choices then random() else ord::double precision end),'[]'::jsonb) from jsonb_array_elements(q.choices) with ordinality j(choice,ord))),'{}'::jsonb) into ordered from public.assessment_questions q where q.id=any(ids);
 insert into public.assessment_attempts(assessment_id,user_id,attempt_no,started_at,deadline,question_order,choice_order,total_points)
 values(a.id,uid,num,now_at,least(now_at+make_interval(mins=>a.duration_minutes),coalesce(a.ends_at,'infinity'::timestamptz)),ids,ordered,total) returning id into rid;
 return rid;
end $$;
create function public.save_assessment_answer(p_attempt uuid,p_question uuid,p_answer jsonb) returns void
language plpgsql security definer set search_path='' as $$
declare x public.assessment_attempts;q public.assessment_questions; a public.course_assessments;
begin
 select * into x from public.assessment_attempts where id=p_attempt and user_id=(select auth.uid()) for update;
 if not found or x.status<>'in_progress' or x.deadline<=clock_timestamp() or not p_question=any(x.question_order) then raise exception 'Attempt closed';end if;
 select * into a from public.course_assessments where id=x.assessment_id;
 if not athari_private.course_member(a.course_id) then raise exception 'Access denied';end if;
 select * into q from public.assessment_questions where id=p_question and assessment_id=x.assessment_id;
 if not found or octet_length(coalesce(p_answer::text,''))>60000 then raise exception 'Invalid answer';end if;
 if p_answer is not null and p_answer<>'null'::jsonb then
  if q.kind='multiple' then
   if jsonb_typeof(p_answer)<>'array' or jsonb_array_length(p_answer)>20 or jsonb_array_length(p_answer)<>(select count(distinct val) from jsonb_array_elements_text(p_answer) val) or exists(select 1 from jsonb_array_elements_text(p_answer) v where not exists(select 1 from jsonb_array_elements(q.choices) c where c->>'id'=v)) then raise exception 'Invalid choices';end if;
  elsif q.kind in ('single','true_false') then
   if jsonb_typeof(p_answer)<>'string' or not exists(select 1 from jsonb_array_elements(q.choices) c where c->>'id'=p_answer#>>'{}') then raise exception 'Invalid choice';end if;
  elsif jsonb_typeof(p_answer)<>'string' then raise exception 'Invalid text answer';end if;
 end if;
 insert into public.assessment_answers(attempt_id,question_id,answer) values(x.id,q.id,p_answer) on conflict(attempt_id,question_id) do update set answer=excluded.answer,updated_at=clock_timestamp();
end $$;
create function public.submit_assessment(p_attempt uuid) returns void
language plpgsql security definer set search_path='' as $$
begin
 if not exists(select 1 from public.assessment_attempts x where x.id=p_attempt and x.user_id=(select auth.uid())) then raise exception 'Access denied';end if;
 perform athari_private.finalize_assessment(p_attempt);
end $$;
create function public.student_assessments(p_course uuid default null) returns jsonb
language plpgsql security definer set search_path='' as $$
declare r record;
begin
 for r in select x.id from public.assessment_attempts x where x.user_id=(select auth.uid()) and x.status='in_progress' and x.deadline<=clock_timestamp() loop perform athari_private.finalize_assessment(r.id);end loop;
 return coalesce((select jsonb_agg(jsonb_build_object('id',a.id,'course_id',a.course_id,'course_slug',c.slug,'course_title',c.title,'title',a.title,'description',a.description,'instructions',a.instructions,'duration_minutes',a.duration_minutes,'starts_at',a.starts_at,'ends_at',a.ends_at,'max_attempts',a.max_attempts,'used_attempts',(select count(*) from public.assessment_attempts x where x.assessment_id=a.id and x.user_id=(select auth.uid())),'available',athari_private.assessment_available(a.id),'attempts',(select coalesce(jsonb_agg(jsonb_build_object('id',x.id,'attempt_no',x.attempt_no,'status',x.status,'deadline',x.deadline,'score',case when athari_private.assessment_result_visible(x,a) then x.score end,'percent',case when athari_private.assessment_result_visible(x,a) then x.percent end,'passed',case when athari_private.assessment_result_visible(x,a) then x.passed end) order by x.attempt_no desc),'[]'::jsonb) from public.assessment_attempts x where x.assessment_id=a.id and x.user_id=(select auth.uid()))) order by a.created_at desc) from public.course_assessments a join public.courses c on c.id=a.course_id where a.status='published' and (p_course is null or a.course_id=p_course) and athari_private.course_member(a.course_id)), '[]'::jsonb);
end $$;
create function public.assessment_attempt_view(p_attempt uuid) returns jsonb
language plpgsql security definer set search_path='' as $$
declare x public.assessment_attempts;a public.course_assessments;visible boolean; show_keys boolean; qlist jsonb;
begin
 select * into x from public.assessment_attempts where id=p_attempt and user_id=(select auth.uid());
 if not found then raise exception 'Access denied';end if;
 select * into a from public.course_assessments where id=x.assessment_id;
 if not athari_private.course_member(a.course_id) then raise exception 'Access denied';end if;
 if x.status='in_progress' and x.deadline<=clock_timestamp() then perform athari_private.finalize_assessment(x.id);select * into x from public.assessment_attempts where id=p_attempt;end if;
 visible:=athari_private.assessment_result_visible(x,a);show_keys:=visible and a.allow_review and (a.correct_policy='after_result' or (a.correct_policy='after_close' and a.ends_at<=clock_timestamp()));
 if x.status='in_progress' or (visible and a.allow_review) then
 select coalesce(jsonb_agg(jsonb_build_object('id',q.id,'prompt',q.prompt,'kind',q.kind,'points',q.points,'choices',x.choice_order->q.id::text,'answer',ans.answer,'score',case when visible then ans.score end,'note',case when visible then ans.grader_note end,'correct',case when show_keys then k.correct end) order by o.ordinality),'[]'::jsonb) into qlist
 from unnest(x.question_order) with ordinality o(id,ordinality) join public.assessment_questions q on q.id=o.id join public.assessment_question_keys k on k.question_id=q.id left join public.assessment_answers ans on ans.attempt_id=x.id and ans.question_id=q.id;
 else qlist:='[]'::jsonb;end if;
 return jsonb_build_object('id',x.id,'title',a.title,'course_id',a.course_id,'status',x.status,'deadline',x.deadline,'started_at',x.started_at,'submitted_at',x.submitted_at,'server_now',clock_timestamp(),'attempt_no',x.attempt_no,'total_points',x.total_points,'visible',visible,'score',case when visible then x.score end,'percent',case when visible then x.percent end,'passed',case when visible then x.passed end,'questions',qlist);
end $$;
create function public.grade_assessment_answer(p_attempt uuid,p_question uuid,p_score numeric,p_note text default '') returns void
language plpgsql security definer set search_path='' as $$
declare x public.assessment_attempts;q public.assessment_questions;oldmark numeric;total numeric;pct numeric;passmark numeric;pending boolean;
begin
 if not athari_private.course_staff('assessments.manage') or p_score is null or p_score<0 or length(coalesce(p_note,''))>2000 then raise exception 'Access denied';end if;
 select * into x from public.assessment_attempts where id=p_attempt and status<>'in_progress' for update;
 if not found or not p_question=any(x.question_order) then raise exception 'Invalid attempt';end if;
 select * into q from public.assessment_questions where id=p_question;if not found or p_score>q.points then raise exception 'Invalid score';end if;
 select score into oldmark from public.assessment_answers where attempt_id=x.id and question_id=q.id;
 insert into public.assessment_grade_history(attempt_id,question_id,grader_id,old_score,new_score,note) values(x.id,q.id,(select auth.uid()),oldmark,p_score,coalesce(p_note,''));
 update public.assessment_answers set score=p_score,grader_note=coalesce(p_note,''),graded_by=(select auth.uid()),updated_at=clock_timestamp() where attempt_id=x.id and question_id=q.id;
 select coalesce(sum(score),0),bool_or(score is null) into total,pending from public.assessment_answers where attempt_id=x.id;
 pct:=round(total*100/nullif(x.total_points,0),2);select pass_percent into passmark from public.course_assessments where id=x.assessment_id;
 update public.assessment_attempts set score=total,percent=pct,passed=case when pending then null else pct>=passmark end,status=case when pending then 'pending_review' else 'graded' end,approved_at=null,approved_by=null where id=x.id;
end $$;
create function public.approve_assessment_result(p_attempt uuid) returns void language plpgsql security definer set search_path='' as $$
begin
 if not athari_private.course_staff('assessments.manage') then raise exception 'Access denied';end if;
 update public.assessment_attempts set status='approved',approved_at=clock_timestamp(),approved_by=(select auth.uid()) where id=p_attempt and status in ('graded','approved');
 if not found then raise exception 'Manual grading required';end if;
end $$;
create function public.finalize_overdue_assessments() returns int language plpgsql security definer set search_path='' as $$
declare r record;n int:=0;
begin
 if not athari_private.course_staff('assessments.manage') then raise exception 'Access denied';end if;
 for r in select id from public.assessment_attempts where status='in_progress' and deadline<=clock_timestamp() order by deadline limit 500 loop perform athari_private.finalize_assessment(r.id);n:=n+1;end loop;
 return n;
end $$;
revoke all on function athari_private.assessment_available(uuid),athari_private.guard_assessment_definition(),athari_private.finalize_assessment(uuid),athari_private.assessment_result_visible(public.assessment_attempts,public.course_assessments) from public,anon,authenticated;
revoke all on function public.save_assessment_question(uuid,uuid,text,text,numeric,int,jsonb,jsonb),public.start_assessment(uuid),public.save_assessment_answer(uuid,uuid,jsonb),public.submit_assessment(uuid),public.student_assessments(uuid),public.assessment_attempt_view(uuid),public.grade_assessment_answer(uuid,uuid,numeric,text),public.approve_assessment_result(uuid),public.finalize_overdue_assessments() from public,anon,authenticated;
grant execute on function public.save_assessment_question(uuid,uuid,text,text,numeric,int,jsonb,jsonb),public.start_assessment(uuid),public.save_assessment_answer(uuid,uuid,jsonb),public.submit_assessment(uuid),public.student_assessments(uuid),public.assessment_attempt_view(uuid),public.grade_assessment_answer(uuid,uuid,numeric,text),public.approve_assessment_result(uuid),public.finalize_overdue_assessments() to authenticated;
create trigger assessments_audit after insert or update on public.course_assessments for each row execute function athari_private.audit_change();
create trigger assessment_question_audit after insert or update on public.assessment_questions for each row execute function athari_private.audit_change();
create trigger attempt_audit after insert or update on public.assessment_attempts for each row execute function athari_private.audit_change();
