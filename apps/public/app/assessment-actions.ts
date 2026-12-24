'use server';
import {redirect} from 'next/navigation';
import {z} from 'zod';
import {supabase} from '../lib/supabase';
const uuid=z.string().uuid();
export async function startAssessment(f:FormData){
 const id=uuid.safeParse(f.get('assessment_id'));if(!id.success)redirect('/assessments?error=1');
 const c=await supabase();const {data:{user}}=await c.auth.getUser();if(!user)redirect('/login?next=%2Fassessments');
 const {data,error}=await c.rpc('start_assessment_attempt',{p_assessment:id.data});
 if(error||!data)redirect(`/assessments/${id.data}?error=unavailable`);
 redirect(`/assessments/${id.data}?attempt=${data}`);
}
export async function saveAssessmentAnswer(f:FormData){
 const assessment=uuid.safeParse(f.get('assessment_id')),attempt=uuid.safeParse(f.get('attempt_id')),question=uuid.safeParse(f.get('question_id'));
 if(!assessment.success||!attempt.success||!question.success)redirect('/assessments?error=1');
 const c=await supabase();const {data:{user}}=await c.auth.getUser();if(!user)redirect('/login');
 const options=f.getAll('option_id').map(String);
 const answer=String(f.get('answer_text')??'').slice(0,5000);
 const {error}=await c.rpc('save_assessment_answer',{p_attempt:attempt.data,p_question:question.data,p_options:options,p_answer:answer||null});
 if(error)redirect(`/assessments/${assessment.data}?attempt=${attempt.data}&error=save`);
 redirect(`/assessments/${assessment.data}?attempt=${attempt.data}&saved=1#q-${question.data}`);
}
export async function submitAssessment(f:FormData){
 const assessment=uuid.safeParse(f.get('assessment_id')),attempt=uuid.safeParse(f.get('attempt_id'));
 if(!assessment.success||!attempt.success)redirect('/assessments?error=1');
 const c=await supabase();const {data:{user}}=await c.auth.getUser();if(!user)redirect('/login');
 const {data,error}=await c.rpc('submit_assessment_attempt',{p_attempt:attempt.data});
 if(error||!data?.length)redirect(`/assessments/${assessment.data}?attempt=${attempt.data}&error=submit`);
 redirect(`/assessments/${assessment.data}/result?attempt=${attempt.data}`);
}
