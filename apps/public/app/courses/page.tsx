import Link from 'next/link';
import {Frame} from '../archive-ui';
import {archive} from '../../lib/archive';
import {supabase} from '../../lib/supabase';
import {updateEnrollment} from './actions';
export const dynamic='force-dynamic';
export default async function Page({searchParams}:{searchParams:Promise<{error?:string;updated?:string}>}){
 const q=await searchParams;
 const c=archive();
 const {data:courses,error}=await c.from('learning_courses').select('id,title,slug,description,published_at').eq('status','Published').or('published_at.is.null,published_at.lte.now').order('published_at',{ascending:false}).limit(100);
 const userClient=await supabase();const {data:{user}}=await userClient.auth.getUser();
 const enrollments=user?await userClient.from('learning_enrollments').select('course_id').eq('user_id',user.id).limit(1000):null;
 const enrolled=new Set((enrollments?.data??[]).map(row=>row.course_id));
 return <Frame><span className="eyebrow">مسارات التعلم</span><h1>الدورات العلمية</h1><p>تظهر الدورات المنشورة فقط. يمكنك الاشتراك ومتابعة الدروس من حسابك.</p>
 {q.updated&&<p role="status">تم تحديث اشتراكك.</p>}{q.error&&<p role="alert">تعذر تحديث الاشتراك. تحقق من حسابك أو حاول لاحقًا.</p>}
 {error?<p role="alert">تعذر تحميل الدورات. قد يلزم تطبيق تحديث قاعدة البيانات.</p>:!courses?.length?<p className="notice">لا توجد دورات منشورة حاليًا.</p>:<div className="section-grid">{courses.map(course=><article key={course.id} className="section-card"><div className="c6-card-body"><h2><Link href={`/courses/${encodeURIComponent(course.slug)}`}>{course.title}</Link></h2><p>{course.description}</p>{user&&!enrollments?.error?<form action={updateEnrollment}><input type="hidden" name="course_id" value={course.id}/><input type="hidden" name="intent" value={enrolled.has(course.id)?'leave':'join'}/><button type="submit">{enrolled.has(course.id)?'إلغاء الاشتراك':'الاشتراك في الدورة'}</button></form>:!user?<Link href="/login">سجل الدخول للاشتراك</Link>:<p role="alert">تعذر التحقق من الاشتراك.</p>}</div></article>)}</div>}
 {enrollments?.error&&<p role="alert">تعذر تحميل اشتراكاتك الحالية.</p>}
 </Frame>;
}
