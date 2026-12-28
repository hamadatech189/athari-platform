CREATE OR REPLACE FUNCTION public.save_assessment_answer(p_attempt uuid, p_question uuid, p_answer jsonb)
 RETURNS void
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare x public.assessment_attempts;q public.assessment_questions; a public.course_assessments;
begin
 select * into x from public.assessment_attempts where id=p_attempt and user_id=(select auth.uid()) for update;
 if not found or x.status<>'in_progress' or x.deadline<=clock_timestamp() or not p_question=any(x.question_order) then raise exception 'Attempt closed';end if;
 select * into a from public.course_assessments where id=x.assessment_id;
 if not athari_private.course_member(a.course_id) then raise exception 'Access denied';end if;
 select * into q from public.assessment_questions where id=p_question and assessment_id=x.assessment_id;
 if not found or octet_length(coalesce(p_answer::text,''))>60000 then raise exception 'Invalid answer';end if;
 if p_answer='[]'::jsonb or (jsonb_typeof(p_answer)='string' and btrim(p_answer#>>'{}')='') then p_answer:=null;end if;
 if p_answer is not null and p_answer<>'null'::jsonb then
  if q.kind='multiple' then
   if jsonb_typeof(p_answer)<>'array' or jsonb_array_length(p_answer)>20 or jsonb_array_length(p_answer)<>(select count(distinct val) from jsonb_array_elements_text(p_answer) val) or exists(select 1 from jsonb_array_elements_text(p_answer) v where not exists(select 1 from jsonb_array_elements(q.choices) c where c->>'id'=v)) then raise exception 'Invalid choices';end if;
  elsif q.kind in ('single','true_false') then
   if jsonb_typeof(p_answer)<>'string' or not exists(select 1 from jsonb_array_elements(q.choices) c where c->>'id'=p_answer#>>'{}') then raise exception 'Invalid choice';end if;
  elsif jsonb_typeof(p_answer)<>'string' then raise exception 'Invalid text answer';end if;
 end if;
 insert into public.assessment_answers(attempt_id,question_id,answer) values(x.id,q.id,p_answer) on conflict(attempt_id,question_id) do update set answer=excluded.answer,updated_at=clock_timestamp();
end $function$;

CREATE OR REPLACE FUNCTION public.assessment_attempt_view(p_attempt uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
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
 return jsonb_build_object('id',x.id,'title',a.title,'course_id',a.course_id,'status',x.status,'deadline',x.deadline,'started_at',x.started_at,'submitted_at',x.submitted_at,'server_now',clock_timestamp(),'attempt_no',x.attempt_no,'total_points',x.total_points,'visible',visible,'score',case when visible then x.score end,'percent',case when visible then x.percent end,'passed',case when visible then x.passed end,'duration_seconds',case when x.submitted_at is not null then greatest(0,extract(epoch from x.submitted_at-x.started_at)::int) end,'correct_count',case when visible then (select count(*) from public.assessment_answers ans join public.assessment_questions q on q.id=ans.question_id where ans.attempt_id=x.id and ans.answer is not null and ans.answer<>'null'::jsonb and ans.score=q.points) end,'wrong_count',case when visible then (select count(*) from public.assessment_answers ans join public.assessment_questions q on q.id=ans.question_id where ans.attempt_id=x.id and ans.answer is not null and ans.answer<>'null'::jsonb and ans.score<q.points) end,'unanswered_count',case when visible then (select count(*) from public.assessment_answers ans where ans.attempt_id=x.id and (ans.answer is null or ans.answer='null'::jsonb)) end,'questions',qlist);
end $function$;

CREATE OR REPLACE FUNCTION public.request_course_certificate(p_course uuid)
 RETURNS uuid
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO ''
AS $function$
declare cfg public.course_certificate_settings;c public.courses;uid uuid:=(select auth.uid());name text;result uuid;
begin
 if uid is null or not athari_private.certificate_eligible(p_course,uid) then raise exception 'Not eligible';end if;
 perform pg_advisory_xact_lock(hashtextextended(uid::text||p_course::text,87));
 select id into result from public.course_certificates where user_id=uid and course_id=p_course;
 if result is not null then return result;end if;
 select * into c from public.courses where id=p_course;cfg:=athari_private.certificate_config(p_course);select display_name into name from public.profiles where id=uid;
 if length(trim(coalesce(name,'')))<2 then raise exception 'Profile incomplete';end if;
 insert into public.course_certificates(user_id,course_id,student_name,course_title,status,issued_at,template,approved_signature)
 values(uid,c.id,name,c.title,case when cfg.require_approval then 'pending' else 'issued' end,case when cfg.require_approval then null else now() end,cfg.template,cfg.approved_signature) returning id into result;
 if not cfg.require_approval then insert into public.user_notifications(user_id,event_key,notification_type,title,body,href) values(uid,'certificate:'||result||':issued','certificate','صدرت شهادتك العلمية',left(c.title,500),'/account/certificates') on conflict(user_id,event_key) do nothing;end if;
 return result;
end $function$;
