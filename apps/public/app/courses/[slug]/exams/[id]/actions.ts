'use server';
import {redirect} from 'next/navigation';
import {requireCompletedStudentProfile} from '../../../../../lib/student-access';
const uuid=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
export async function submitExam(form:FormData){
 const {client}=await requireCompletedStudentProfile();
 const exam=String(form.get('exam')??''),slug=String(form.get('slug')??'');
 if(!uuid.test(exam)||slug.length>150||!/^[a-zA-Z0-9_-]+$/.test(slug))redirect('/courses?error=invalid');
 const answers:Record<string,number>={};
 for(const [key,value] of form.entries()){
  if(!key.startsWith('answer_'))continue;
  const id=key.slice(7),choice=String(value);
  if(!uuid.test(id)||!/^\d$/.test(choice)||Object.keys(answers).length>=500)redirect('/courses?error=invalid');
  answers[id]=Number(choice);
 }
 if(!Object.keys(answers).length)redirect(`/courses/${slug}/exams/${exam}?error=incomplete`);
 const {error}=await client.rpc('learning_submit_exam',{p_exam:exam,p_answers:answers});
 if(error)redirect(`/courses/${slug}/exams/${exam}?error=submit`);
 redirect(`/courses/${slug}/exams/${exam}?submitted=1`);
}
