import Link from 'next/link';
import {Frame} from '../archive-ui';
import {requireCompletedStudentProfile} from '../../lib/student-access';
import {issueCertificate} from './actions';
export const dynamic='force-dynamic';
export default async function Page({searchParams}:{searchParams:Promise<{error?:string;issued?:string}>}){
 const q=await searchParams;const {client,user}=await requireCompletedStudentProfile();
 const [enrollments,certificates,attempts]=await Promise.all([
  client.from('learning_enrollments').select('course_id').eq('user_id',user.id).limit(1000),
  client.from('learning_certificates').select('id,course_id,verification_code,issued_at').eq('user_id',user.id).order('issued_at',{ascending:false}).limit(1000),
  client.from('learning_attempts').select('exam_id,passed').eq('user_id',user.id).eq('passed',true).limit(1000)
 ]);
 if(enrollments.error||certificates.error||attempts.error)throw new Error('تعذر تحميل الشهادات أو المحاولات');
 const courseIds=[...new Set([...(enrollments.data??[]).map(x=>x.course_id),...(certificates.data??[]).map(x=>x.course_id)])];
 const courses=courseIds.length?await client.from('learning_courses').select('id,title').in('id',courseIds):null;
 if(courses?.error)throw new Error('تعذر تحميل أسماء الدورات');
 const titles=new Map((courses?.data??[]).map(x=>[x.id,x.title]));
 const passedExams=[...new Set((attempts.data??[]).map(x=>x.exam_id))];
 const examRows=passedExams.length?await client.from('learning_exams').select('id,course_id').in('id',passedExams):null;
 if(examRows?.error)throw new Error('تعذر التحقق من الاختبارات');
 const passedCourses=new Set((examRows?.data??[]).map(x=>x.course_id));
 const issued=new Set((certificates.data??[]).map(x=>x.course_id));
 return <Frame><h1>شهاداتي العلمية</h1><p>تصدر الشهادة فقط بعد نجاح موثق في اختبار إحدى الدورات المشترك بها. رمز التحقق خاص بك، ولا تُنشر بياناتك الشخصية للعامة.</p>
 {q.issued&&<p role="status">تم إصدار شهادتك أو استرجاعها.</p>}{q.error&&<p role="alert">تعذر إصدار الشهادة. يلزم اشتراك قائم ونتيجة ناجحة موثقة.</p>}
 {(certificates.data??[]).length?<div className="section-grid">{certificates.data!.map(x=><article key={x.id} className="section-card"><h2>{titles.get(x.course_id)??'دورة علمية'}</h2><p>شهادة إتمام واجتياز اختبار</p><p>تاريخ الإصدار: <time dateTime={x.issued_at}>{new Date(x.issued_at).toLocaleDateString('ar-EG')}</time></p><p>رمز الشهادة: <code dir="ltr">{x.verification_code}</code></p><button type="button" onClick={undefined} hidden> </button></article>)}</div>:<p>لم تصدر شهادات لحسابك حتى الآن.</p>}
 <h2>الشهادات المتاحة للإصدار</h2>{(enrollments.data??[]).filter(x=>passedCourses.has(x.course_id)&&!issued.has(x.course_id)).length?(enrollments.data??[]).filter(x=>passedCourses.has(x.course_id)&&!issued.has(x.course_id)).map(x=><form key={x.course_id} action={issueCertificate}><input type="hidden" name="course_id" value={x.course_id}/><button type="submit">إصدار شهادة: {titles.get(x.course_id)??'الدورة'}</button></form>):<p>لا توجد شهادات جديدة مستحقة حاليًا.</p>}
 <p><Link href="/courses">العودة للدورات</Link></p></Frame>;
}
