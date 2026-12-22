import Link from 'next/link';
import {notFound} from 'next/navigation';
import {Frame} from '../../archive-ui';
import {archive,href,type Entry} from '../../../lib/archive';
import {supabase} from '../../../lib/supabase';
import {updateEnrollment} from '../actions';
export const dynamic='force-dynamic';
export default async function Page({params}:{params:Promise<{slug:string}>}){
 const {slug}=await params;
 const c=archive();
 const {data:course,error}=await c.from('learning_courses').select('id,title,description,slug').eq('slug',slug).eq('status','Published').or('published_at.is.null,published_at.lte.now').maybeSingle();
 if(error)throw new Error('تعذر قراءة الدورة');if(!course)notFound();
 const {data:lessons,error:lessonError}=await c.from('learning_lessons').select('id,position,title,content_id').eq('course_id',course.id).order('position').limit(300);
 if(lessonError)throw new Error('تعذر قراءة دروس الدورة');
 const ids=(lessons??[]).map(row=>row.content_id);
 const items=ids.length?await c.from('content_items').select('id,kind,title,slug,summary,published_at').in('id',ids).eq('status','Published').is('deleted_at',null).or('published_at.is.null,published_at.lte.now'):null;
 if(items?.error)throw new Error('تعذر قراءة المواد المرتبطة بالدورة');
 const byId=new Map(((items?.data??[]) as Entry[]).map(row=>[row.id,row]));
 const {data:exams,error:examsError}=await c.from('learning_exams').select('id,title,passing_percent').eq('course_id',course.id).eq('status','Published').limit(100);
 if(examsError)throw new Error('تعذر تحميل اختبارات الدورة');
 const client=await supabase();const {data:{user}}=await client.auth.getUser();
 const enrollment=user?await client.from('learning_enrollments').select('id').eq('user_id',user.id).eq('course_id',course.id).maybeSingle():null;
 return <Frame><Link href="/courses">كل الدورات</Link><h1>{course.title}</h1><p className="archive-prose">{course.description}</p>
 {user&&!enrollment?.error?<form action={updateEnrollment}><input type="hidden" name="course_id" value={course.id}/><input type="hidden" name="intent" value={enrollment?.data?'leave':'join'}/><button type="submit">{enrollment?.data?'إلغاء الاشتراك':'الاشتراك في الدورة'}</button></form>:!user?<p><Link href="/login">سجل الدخول للاشتراك</Link></p>:<p role="alert">تعذر التحقق من حالة الاشتراك.</p>}
 <h2>دروس الدورة</h2>{lessons?.length?<ol className="archive-episodes">{lessons.flatMap(lesson=>{const item=byId.get(lesson.content_id);return item?[<li key={lesson.id}><Link href={href(item)}>{lesson.position}. {lesson.title}</Link></li>]:[];})}</ol>:<p className="notice">لم تُنشر دروس لهذه الدورة بعد.</p>}
 <h2>اختبارات الدورة</h2>{exams?.length?<ul>{exams.map(exam=><li key={exam.id}><Link href={`/courses/${encodeURIComponent(slug)}/exams/${exam.id}`}>{exam.title} — درجة النجاح {exam.passing_percent}%</Link></li>)}</ul>:<p className="notice">لا توجد اختبارات منشورة لهذه الدورة حاليًا.</p>}
 </Frame>;
}
