-- Assessment integrity hardening: serialized attempt limits, server-enforced timers,
-- RPC-only student writes, and controlled grading of submitted short answers.
begin;

-- Students must not write attempts or answers directly. All writes go through
-- the authenticated SECURITY DEFINER RPCs below.
drop policy if exists attempts_own_insert on public.assessment_attempts;
drop policy if exists answers_own_insert on public.assessment_answers;
revoke insert,update,delete on public.assessment_attempts from authenticated;
revoke insert,update,delete on public.assessment_answers from authenticated;
grant select on public.assessment_attempts,public.assessment_answers to authenticated;

create or replace function public.start_assessment_attempt(p_assessment uuid)
returns uuid language plpgsql security definer set search_path='' as $$
declare a public.assessments%rowtype; result_id uuid; used_count integer;
begin
 if auth.uid() is null then raise exception 'Sign in required'; end if;
 -- Serialize starts for this user/assessment pair so simultaneous requests cannot
 -- both pass the maximum-attempt check.
 perform pg_advisory_xact_lock(hashtextextended(auth.uid()::text||':'||p_assessment::text,0));
 select * into a from public.assessments where id=p_assessment and status='Published' for share;
 if not found then raise exception 'Assessment unavailable'; end if;
 if a.available_from is not null and a.available_from>now() then raise exception 'Assessment not open'; end if;
 if a.available_until is not null and a.available_until<=now() then raise exception 'Assessment closed'; end if;
 if a.course_id is not null and exists(select 1 from public.courses c where c.id=a.course_id and c.access_level='enrolled')
  and not exists(select 1 from public.course_enrollments e where e.course_id=a.course_id and e.user_id=auth.uid() and e.status='active') then
  raise exception 'Course enrollment required';
 end if;
 select count(*) into used_count from public.assessment_attempts where assessment_id=p_assessment and user_id=auth.uid();
 if a.max_attempts is not null and used_count>=a.max_attempts then raise exception 'Maximum attempts reached'; end if;
 insert into public.assessment_attempts(assessment_id,user_id) values(p_assessment,auth.uid()) returning id into result_id;
 return result_id;
end $$;
revoke all on function public.start_assessment_attempt(uuid) from public,anon;
grant execute on function public.start_assessment_attempt(uuid) to authenticated;

create or replace function public.save_assessment_answer(p_attempt uuid,p_question uuid,p_options uuid[] default '{}',p_answer text default null)
returns void language plpgsql security definer set search_path='' as $$
declare a public.assessment_attempts%rowtype; exam public.assessments%rowtype;
 q public.assessment_questions%rowtype; valid_count integer; chosen_count integer;
begin
 if auth.uid() is null then raise exception 'Sign in required'; end if;
 select * into a from public.assessment_attempts
 where id=p_attempt and user_id=auth.uid() and status='in_progress' for update;
 if not found then raise exception 'Attempt unavailable'; end if;
 select * into exam from public.assessments where id=a.assessment_id;
 if exam.duration_minutes is not null and now()>a.started_at+make_interval(mins=>exam.duration_minutes) then
  update public.assessment_attempts set status='expired',submitted_at=now() where id=p_attempt;
  return;
 end if;
 if exam.available_until is not null and now()>exam.available_until then
  update public.assessment_attempts set status='expired',submitted_at=now() where id=p_attempt;
  return;
 end if;
 select * into q from public.assessment_questions where id=p_question and assessment_id=a.assessment_id;
 if not found then raise exception 'Question unavailable'; end if;
 chosen_count:=coalesce(cardinality(p_options),0);
 if q.question_type in ('single_choice','true_false','multiple_choice') then
  if length(coalesce(p_answer,''))>0 then raise exception 'Text answer not allowed for this question'; end if;
  if q.question_type in ('single_choice','true_false') and chosen_count>1 then raise exception 'Choose one option'; end if;
  if chosen_count>0 then
   select count(*) into valid_count from public.assessment_options
    where question_id=p_question and id=any(p_options);
   if valid_count<>chosen_count then raise exception 'Invalid or duplicate answer options'; end if;
  end if;
 else
  if chosen_count>0 then raise exception 'Options not allowed for text question'; end if;
  if length(coalesce(p_answer,''))>5000 then raise exception 'Answer too long'; end if;
 end if;
 insert into public.assessment_answers(attempt_id,question_id,selected_option_ids,answer_text)
 values(p_attempt,p_question,coalesce(p_options,'{}'::uuid[]),nullif(trim(coalesce(p_answer,'')),''))
 on conflict(attempt_id,question_id) do update
 set selected_option_ids=excluded.selected_option_ids,answer_text=excluded.answer_text,
     awarded_points=null,is_correct=null;
end $$;
revoke all on function public.save_assessment_answer(uuid,uuid,uuid[],text) from public,anon;
grant execute on function public.save_assessment_answer(uuid,uuid,uuid[],text) to authenticated;

create or replace function public.submit_assessment_attempt(p_attempt uuid)
returns table(score numeric,max_score numeric,passed boolean,needs_manual_review boolean)
language plpgsql security definer set search_path='' as $$
declare a public.assessment_attempts%rowtype; exam public.assessments%rowtype;
 total numeric:=0; earned numeric:=0; q record; ans public.assessment_answers%rowtype;
 correct_ids uuid[]; selected_count integer; correct_count integer;
 manual boolean:=false; pass_value numeric;
begin
 if auth.uid() is null then raise exception 'Sign in required'; end if;
 select * into a from public.assessment_attempts
 where id=p_attempt and user_id=auth.uid() and status='in_progress' for update;
 if not found then raise exception 'Attempt not available'; end if;
 select * into exam from public.assessments where id=a.assessment_id;
 select pass_mark into pass_value from public.assessments where id=a.assessment_id;
 if (exam.duration_minutes is not null and now()>a.started_at+make_interval(mins=>exam.duration_minutes))
    or (exam.available_until is not null and now()>exam.available_until) then
  update public.assessment_attempts set status='expired',submitted_at=now() where id=p_attempt;
  return query select null::numeric,null::numeric,null::boolean,false;
  return;
 end if;
 for q in select id,question_type,points from public.assessment_questions where assessment_id=a.assessment_id loop
  total:=total+q.points;
  select * into ans from public.assessment_answers where attempt_id=p_attempt and question_id=q.id;
  if q.question_type='short_answer' then
   if ans.id is not null and length(trim(coalesce(ans.answer_text,'')))>0 then
    manual:=true;
    update public.assessment_answers set awarded_points=null,is_correct=null where id=ans.id;
   elsif ans.id is not null then
    update public.assessment_answers set awarded_points=0,is_correct=false where id=ans.id;
   end if;
   continue;
  end if;
  select coalesce(array_agg(id order by id),'{}'::uuid[]) into correct_ids
   from public.assessment_options where question_id=q.id and is_correct;
  selected_count:=coalesce(cardinality(ans.selected_option_ids),0);
  correct_count:=coalesce((select count(*) from unnest(ans.selected_option_ids) x where x=any(correct_ids)),0);
  if cardinality(correct_ids)>0 and selected_count=cardinality(correct_ids) and correct_count=cardinality(correct_ids) then
   earned:=earned+q.points;
   if ans.id is not null then update public.assessment_answers set awarded_points=q.points,is_correct=true where id=ans.id; end if;
  elsif ans.id is not null then
   update public.assessment_answers set awarded_points=0,is_correct=false where id=ans.id;
  end if;
 end loop;
 update public.assessment_attempts set status=case when manual then 'submitted' else 'graded' end,
  submitted_at=now(),score=earned,max_score=total,
  passed=case when manual or total=0 then null else earned/total*100>=pass_value end
 where id=p_attempt;
 return query select earned,total,
  case when manual or total=0 then null else earned/total*100>=pass_value end,manual;
end $$;
revoke all on function public.submit_assessment_attempt(uuid) from public,anon;
grant execute on function public.submit_assessment_attempt(uuid) to authenticated;

-- Manual grading is allowed only for an answer belonging to a submitted attempt.
create or replace function public.grade_short_answer(p_answer uuid,p_points numeric,p_feedback text default '')
returns table(attempt_id uuid,graded boolean,score numeric,max_score numeric,passed boolean)
language plpgsql security definer set search_path='' as $$
declare a public.assessment_answers%rowtype; q public.assessment_questions%rowtype;
 total numeric; earned numeric; pass_value numeric; still_pending boolean; attempt_status text;
begin
 if not athari_private.admin_has_permission('assessments.manage') then raise exception 'Not authorized'; end if;
 select aa.* into a from public.assessment_answers aa
 join public.assessment_attempts at on at.id=aa.attempt_id
 where aa.id=p_answer and at.status='submitted' for update of aa;
 if not found then raise exception 'Submitted answer not found'; end if;
 select * into q from public.assessment_questions where id=a.question_id;
 if q.question_type<>'short_answer' then raise exception 'Only short answers can be manually graded'; end if;
 if p_points is null or p_points<0 or p_points>q.points then raise exception 'Invalid score'; end if;
 update public.assessment_answers set awarded_points=p_points,is_correct=(p_points=q.points),
  grader_feedback=left(coalesce(p_feedback,''),3000) where id=p_answer;
 select exists(select 1 from public.assessment_answers aa join public.assessment_questions qq on qq.id=aa.question_id
  where aa.attempt_id=a.attempt_id and qq.question_type='short_answer'
    and length(trim(coalesce(aa.answer_text,'')))>0 and aa.awarded_points is null)
 into still_pending;
 select coalesce(sum(qq.points),0),coalesce(sum(coalesce(aa.awarded_points,0)),0)
 into total,earned from public.assessment_questions qq
 left join public.assessment_answers aa on aa.question_id=qq.id and aa.attempt_id=a.attempt_id
 where qq.assessment_id=(select assessment_id from public.assessment_attempts where id=a.attempt_id);
 select pass_mark into pass_value from public.assessments
 where id=(select assessment_id from public.assessment_attempts where id=a.attempt_id);
 if not still_pending then
  update public.assessment_attempts set status='graded',score=earned,max_score=total,
   passed=(case when total=0 then false else earned/total*100 end)>=pass_value
  where id=a.attempt_id;
 end if;
 return query select a.attempt_id,not still_pending,earned,total,
  case when still_pending then null else (case when total=0 then false else earned/total*100 end)>=pass_value end;
end $$;
revoke all on function public.grade_short_answer(uuid,numeric,text) from public,anon;
grant execute on function public.grade_short_answer(uuid,numeric,text) to authenticated;

notify pgrst,'reload schema';
commit;
