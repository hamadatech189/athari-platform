'use server';
import {redirect} from 'next/navigation';
import {requireCompletedStudentProfile} from '../../lib/student-access';
const uuid=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
export async function issueCertificate(form:FormData){
 const {client}=await requireCompletedStudentProfile();
 const id=String(form.get('course_id')??'');
 if(!uuid.test(id))redirect('/certificates?error=invalid');
 const {error}=await client.rpc('learning_issue_certificate',{p_course:id});
 redirect(error?'/certificates?error=eligibility':'/certificates?issued=1');
}
