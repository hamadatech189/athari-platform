'use server';
import {redirect} from 'next/navigation';
import {revalidatePath} from 'next/cache';
import {requireCompletedStudentProfile} from '../../lib/student-access';
const uuid=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
export async function updateEnrollment(form:FormData){
 const {client,user}=await requireCompletedStudentProfile();
 const id=String(form.get('course_id')??'');
 const intent=String(form.get('intent')??'');
 if(!uuid.test(id)||!['join','leave'].includes(intent))redirect('/courses?error=invalid');
 if(intent==='join'){
  const course=await client.from('learning_courses').select('id').eq('id',id).eq('status','Published').or('published_at.is.null,published_at.lte.now').maybeSingle();
  if(course.error||!course.data)redirect('/courses?error=unavailable');
  const result=await client.from('learning_enrollments').upsert({course_id:id,user_id:user.id},{onConflict:'user_id,course_id',ignoreDuplicates:true});
  if(result.error)redirect('/courses?error=save');
 }else{
  const result=await client.from('learning_enrollments').delete().eq('course_id',id).eq('user_id',user.id);
  if(result.error)redirect('/courses?error=save');
 }
 revalidatePath('/courses');revalidatePath('/account');
 redirect('/courses?updated=1');
}
