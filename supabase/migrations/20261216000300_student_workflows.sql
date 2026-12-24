-- Student learning workflows: secure enrollment, lesson progress, and assessment attempts.
begin;

-- Students must not read answer keys. A normal view runs with its owner's rights,
-- exposing only the safe option projection while the base table remains admin-only.
create or replace view public.assessment_options_public
with (security_invoker=false) as
 select o.id,o.question_id,o.option_text,o.display_order
 from public.assessment_options o
 join public.assessment_questions q on q.id=o.question_id
 join public.assessments a on a.id=q.assessment_id
 where a.status='Published';
grant select on public.assessment_options_public to authenticated;

-- Enrolled-only course lessons are visible only to active enrollees, except preview lessons.
drop policy if exists course_lessons_read_signed_in on public.course_lessons;
create policy course_lessons_read_signed_in on public.course_lessons for select to authenticated
 using(
  exists(
   select 1 from public.course_sections s join public.courses c on c.id=s.course_id
   where s.id=section_id and c.status='Published' and c.deleted_at is null
    and (c.access_level='account' or is_preview
     or exists(select 1 from public.course_enrollments e where e.course_id=c.id and e.user_id=auth.uid() and e.status='active'))
  ) or athari_private.admin_has_permission('courses.manage')
 );

-- A student can enroll in a published course, but cannot forge another student's enrollment.
create or replace function public.enroll_course(p_course uuid)
returns uuid language plpgsql security definer set search_path='' as $$
declare result_id uuid;
begin
 if auth.uid() is null then raise exception 'Sign in required'; end if;
 if not exists(select 1 from public.courses c where c.id=p_course and c.status='Published'
   and c.deleted_at is null and c.enrollment_open and c.access_level='enrolled') then
  raise exception 'Enrollment unavailable';
 end if;
 insert into public.course_enrollments(course_id,user_id,status)
 values(p_course,auth.uid(),'active')
 on conflict(course_id,user_id) do update set status='active'
 returning id into result_id;
 return result_id;
end $$;
revoke all on function public.enroll_course(uuid) from public,anon;
grant execute on function public.enroll_course(uuid) to authenticated;

-- Start attempt only when available; enforce max attempts server-side.
create or replace function public.start_assessment_attempt(p_assessment uuid)
returns uuid language plpgsql security definer set search_path='' as $$
declare a public.assessments%rowtype; result_id uuid; used_count integer;
begin
 if auth.uid() is null then raise exception 'Sign in required'; end if;
 select * into a from public.assessments where id=p_assessment and status='Published';
 if not found then raise exception 'Assessment unavailable'; end if;
 if a.available_from is not null and a.available_from>now() then raise exception 'Assessment not open'; end if;
 if a.available_until is not null and a.available_until<now() then raise exception 'Assessment closed'; end if;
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

-- Save answers through a server function; students cannot change an already submitted attempt.
create or replace function public.save_assessment_answer(p_attempt uuid,p_question uuid,p_options uuid[] default '{}',p_answer text default null)
returns void language plpgsql security definer set search_path='' as $$
declare aid uuid; qtype text; valid_count integer; chosen_count integer;
begin
 if auth.uid() is null then raise exception 'Sign in required'; end if;
 select assessment_id into aid from public.assessment_attempts
 where id=p_attempt and user_id=auth.uid() and status='in_progress' for update;
 if aid is null then raise exception 'Attempt unavailable'; end if;
 select question_type into qtype from public.assessment_questions where id=p_question and assessment_id=aid;
 if qtype is null then raise exception 'Question unavailable'; end if;
 if qtype in ('single_choice','true_false','multiple_choice') then
  select count(*) into valid_count from public.assessment_options
   where question_id=p_question and id=any(coalesce(p_options,'{}'::uuid[]));
  chosen_count:=coalesce(cardinality(p_options),0);
  if valid_count<>chosen_count or chosen_count=0 then raise exception 'Invalid answer options'; end if;
  if qtype in ('single_choice','true_false') and chosen_count<>1 then raise exception 'Choose one option'; end if;
 else
  if length(coalesce(p_answer,''))>5000 then raise exception 'Answer too long'; end if;
 end if;
 insert into public.assessment_answers(attempt_id,question_id,selected_option_ids,answer_text)
 values(p_attempt,p_question,coalesce(p_options,'{}'::uuid[]),nullif(p_answer,''))
 on conflict(attempt_id,question_id) do update set selected_option_ids=excluded.selected_option_ids,answer_text=excluded.answer_text;
end $$;
revoke all on function public.save_assessment_answer(uuid,uuid,uuid[],text) from public,anon;
grant execute on function public.save_assessment_answer(uuid,uuid,uuid[],text) to authenticated;

-- Manual-answer items remain pending review; objective answers are graded by the database.
drop function if exists public.submit_assessment_attempt(uuid);
create function public.submit_assessment_attempt(p_attempt uuid)
returns table(score numeric,max_score numeric,passed boolean,needs_manual_review boolean)
language plpgsql security definer set search_path='' as $$
declare aid uuid; total numeric:=0; earned numeric:=0; q record; ans public.assessment_answers%rowtype;
 correct_ids uuid[]; selected_count integer; correct_count integer; manual boolean:=false;
 pass_value numeric;
begin
 select assessment_id into aid from public.assessment_attempts
 where id=p_attempt and user_id=auth.uid() and status='in_progress' for update;
 if aid is null then raise exception 'Attempt not available'; end if;
 select pass_mark into pass_value from public.assessments where id=aid;
 for q in select id,question_type,points from public.assessment_questions where assessment_id=aid loop
  total:=total+q.points;
  select * into ans from public.assessment_answers where attempt_id=p_attempt and question_id=q.id;
  if q.question_type='short_answer' then
   manual:=true;
   if ans.id is not null then
    update public.assessment_answers set awarded_points=null,is_correct=null where id=ans.id;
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
 update public.assessment_attempts a set status=case when manual then 'submitted' else 'graded' end,
  submitted_at=now(),score=earned,max_score=total,
  passed=case when manual then null else (case when total=0 then false else earned/total*100 end)>=pass_value end
 where a.id=p_attempt;
 return query select earned,total,(case when manual then null else (case when total=0 then false else earned/total*100 end)>=pass_value end),manual;
end $$;
revoke all on function public.submit_assessment_attempt(uuid) from public,anon;
grant execute on function public.submit_assessment_attempt(uuid) to authenticated;

-- Progress is updated through a function that verifies lesson membership and enrollment.
create or replace function public.update_course_lesson_progress(p_lesson uuid,p_position integer,p_completed boolean default false)
returns void language plpgsql security definer set search_path='' as $$
declare cid uuid; access text;
begin
 if auth.uid() is null then raise exception 'Sign in required'; end if;
 select c.id,c.access_level into cid,access
 from public.course_lessons l join public.course_sections s on s.id=l.section_id
 join public.courses c on c.id=s.course_id
 where l.id=p_lesson and c.status='Published' and c.deleted_at is null;
 if cid is null then raise exception 'Lesson unavailable'; end if;
 if access='enrolled' and not exists(select 1 from public.course_enrollments e where e.course_id=cid and e.user_id=auth.uid() and e.status='active') then
  raise exception 'Enrollment required';
 end if;
 insert into public.course_lesson_progress(user_id,lesson_id,position_seconds,completed)
 values(auth.uid(),p_lesson,greatest(0,least(coalesce(p_position,0),86400)),coalesce(p_completed,false))
 on conflict(user_id,lesson_id) do update set
  position_seconds=greatest(public.course_lesson_progress.position_seconds,excluded.position_seconds),
  completed=public.course_lesson_progress.completed or excluded.completed,updated_at=now();
end $$;
revoke all on function public.update_course_lesson_progress(uuid,integer,boolean) from public,anon;
grant execute on function public.update_course_lesson_progress(uuid,integer,boolean) to authenticated;

drop policy if exists answers_own_update on public.assessment_answers;
create policy answers_own_update on public.assessment_answers for update to authenticated
 using(exists(select 1 from public.assessment_attempts a where a.id=attempt_id and a.user_id=auth.uid() and a.status='in_progress'))
 with check(exists(select 1 from public.assessment_attempts a where a.id=attempt_id and a.user_id=auth.uid() and a.status='in_progress'));


-- Permit signed-in students to resolve media assets explicitly attached to lessons
-- they can access. Other archive media checks remain unchanged.
create or replace function public.archive_asset(asset uuid)
returns table(provider text,bucket text,object_path text,mime_type text,size_bytes bigint,duration_seconds numeric,width integer,height integer)
language sql stable security definer set search_path='' as $$
 select m.provider,m.bucket,m.object_path,m.mime_type,m.size_bytes,m.duration_seconds,m.width,m.height
 from public.media_assets m where auth.uid() is not null and m.id=asset and m.status='Ready'
 and (
  exists(select 1 from public.content_items c where c.status='Published' and c.deleted_at is null
   and (c.published_at is null or c.published_at<=now())
   and (c.cover_id=m.id or exists(select 1 from public.audio_lessons a where a.content_id=c.id and a.asset_id=m.id)
    or exists(select 1 from public.video_lessons v where v.content_id=c.id and v.asset_id=m.id)
    or exists(select 1 from public.books b where b.content_id=c.id and b.asset_id=m.id)
    or exists(select 1 from public.daawa_clips d where d.content_id=c.id and d.asset_id=m.id)
    or exists(select 1 from public.fatwas f where f.content_id=c.id and f.attachment_id=m.id)))
  or exists(select 1 from public.course_lessons l join public.course_sections s on s.id=l.section_id
   join public.courses c on c.id=s.course_id where l.asset_id=m.id and c.status='Published' and c.deleted_at is null
   and (c.access_level='account' or l.is_preview or exists(select 1 from public.course_enrollments e
    where e.course_id=c.id and e.user_id=auth.uid() and e.status='active')))
 )
$$;
revoke all on function public.archive_asset(uuid) from public,anon;
grant execute on function public.archive_asset(uuid) to authenticated;


-- Manual grading support for short-answer questions.
alter table public.assessment_answers add column if not exists grader_feedback text not null default '';
drop policy if exists answers_admin_update on public.assessment_answers;
create policy answers_admin_update on public.assessment_answers for update to authenticated
 using(athari_private.admin_has_permission('assessments.manage'))
 with check(athari_private.admin_has_permission('assessments.manage'));
grant update on public.assessment_answers to authenticated;

create or replace function public.grade_short_answer(p_answer uuid,p_points numeric,p_feedback text default '')
returns table(attempt_id uuid,graded boolean,score numeric,max_score numeric,passed boolean)
language plpgsql security definer set search_path='' as $$
declare a public.assessment_answers%rowtype; q public.assessment_questions%rowtype;
 total numeric; earned numeric; pass_value numeric; still_pending boolean;
begin
 if not athari_private.admin_has_permission('assessments.manage') then raise exception 'Not authorized'; end if;
 select * into a from public.assessment_answers where id=p_answer for update;
 if not found then raise exception 'Answer not found'; end if;
 select * into q from public.assessment_questions where id=a.question_id;
 if q.question_type<>'short_answer' then raise exception 'Only short answers can be manually graded'; end if;
 if p_points<0 or p_points>q.points then raise exception 'Invalid score'; end if;
 update public.assessment_answers set awarded_points=p_points,is_correct=(p_points=q.points),
  grader_feedback=left(coalesce(p_feedback,''),3000) where id=p_answer;
 select exists(select 1 from public.assessment_answers aa join public.assessment_questions qq on qq.id=aa.question_id
  where aa.attempt_id=a.attempt_id and qq.question_type='short_answer' and aa.awarded_points is null)
 into still_pending;
 select coalesce(sum(qq.points),0),coalesce(sum(aa.awarded_points),0)
 into total,earned from public.assessment_questions qq left join public.assessment_answers aa
 on aa.question_id=qq.id and aa.attempt_id=a.attempt_id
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

commit;
