import Link from 'next/link';
import {notFound} from 'next/navigation';
import {Frame} from '../../../../archive-ui';
import {requireCompletedStudentProfile} from '../../../../../lib/student-access';
import {submitExam} from './actions';
export const dynamic='force-dynamic';
type Question={question_id:string;position:number;prompt:string;options:unknown};
export default async function Page({params,searchParams}:{params:Promise<{slug:string;id:string}>;searchParams:Promise<{error?:string;submitted?:string}>}){
 const {slug,id}=await params;const q=await searchParams;
 const {client,user}=await requireCompletedStudentProfile();
 const course=await client.from('learning_courses').select('id,title').eq('slug',slug).eq('status','Published').or('published_at.is.null,published_at.lte.now').maybeSingle();
 if(course.error)throw new Error('تعذر تحميل الدورة');if(!course.data)notFound();
 const exam=await client.from('learning_exams').select('id,title,passing_percent,max_attempts').eq('id',id).eq('course_id',course.data.id).eq('status','Published').maybeSingle();
 if(exam.error)throw new Error('تعذر تحميل الاختبار');if(!exam.data)notFound();
 const enrollment=await client.from('learning_enrollments').select('id').eq('course_id',course.data.id).eq('user_id',user.id).maybeSingle();
 if(enrollment.error)throw new Error('تعذر التحقق من الاشتراك');
 if(!enrollment.data)return <Frame><h1>{exam.data.title}</h1><p role="alert">اشترك في الدورة أولًا لدخول الاختبار.</p><Link href={`/courses/${encodeURIComponent(slug)}`}>العودة للدورة</Link></Frame>;
 const [questions,attempts]=await Promise.all([client.rpc('learning_exam_questions',{p_exam:id}),client.from('learning_attempts').select('id,score,passed,submitted_at,attempt_number').eq('exam_id',id).eq('user_id',user.id).order('attempt_number',{ascending:false}).limit(20)]);
 if(questions.error||attempts.error)throw new Error('تعذر تحميل الاختبار أو المحاولات');
 const rows=(questions.data??[]) as Question[];const remaining=Math.max(0,exam.data.max_attempts-(attempts.data?.length??0));
 return <Frame><Link href={`/courses/${encodeURIComponent(slug)}`}>العودة للدورة</Link><h1>{exam.data.title}</h1><p>درجة النجاح: {exam.data.passing_percent}% — المحاولات المتبقية: {remaining}</p>
 {q.submitted&&<p role="status">تم تصحيح المحاولة وحفظ نتيجتها.</p>}{q.error&&<p role="alert">تعذر إرسال الإجابات. تأكد من الإجابة عن جميع الأسئلة وتوفر محاولات.</p>}
 {!!attempts.data?.length&&<section><h2>محاولاتي السابقة</h2><ol>{attempts.data.map(a=><li key={a.id}>المحاولة {a.attempt_number}: {a.score}% — {a.passed?'ناجح':'لم يجتز'} — <time dateTime={a.submitted_at}>{new Date(a.submitted_at).toLocaleDateString('ar-EG')}</time></li>)}</ol></section>}
 {remaining===0?<p role="status">استُنفدت المحاولات المسموحة لهذا الاختبار.</p>:rows.length?<form action={submitExam}><input type="hidden" name="exam" value={id}/><input type="hidden" name="slug" value={slug}/>{rows.map(question=><fieldset key={question.question_id}><legend>{question.position}. {question.prompt}</legend>{Array.isArray(question.options)&&question.options.map((option,i)=><label key={i} style={{display:'block',marginBlock:8}}><input type="radio" name={`answer_${question.question_id}`} value={i} required/> {String(option)}</label>)}</fieldset>)}<button type="submit">تسليم الإجابات للتصحيح</button></form>:<p className="notice">لا توجد أسئلة منشورة لهذا الاختبار.</p>}
 </Frame>;
}
