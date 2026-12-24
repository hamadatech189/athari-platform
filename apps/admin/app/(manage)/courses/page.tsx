import {requirePermission} from '../../../lib/access';
import {saveCourse,saveCourseSection,saveCourseLesson} from '../module-actions';
export const dynamic='force-dynamic';
export default async function Courses({searchParams}:{searchParams:Promise<Record<string,string|undefined>>}){
 const {c}=await requirePermission('courses.manage');const q=await searchParams;
 const [courses,sections,lessons]=await Promise.all([
  c.from('courses').select('*').is('deleted_at',null).order('created_at',{ascending:false}).limit(100),
  c.from('course_sections').select('*').order('display_order').limit(300),
  c.from('course_lessons').select('*').order('display_order').limit(500)
 ]);
 const error=courses.error||sections.error||lessons.error;
 return <><h1>إدارة الدورات التعليمية</h1><p>إنشاء الدورات وتقسيمها إلى وحدات ودروس وربط الدروس بالمحتوى أو ملفات الفيديو.</p>{q.saved&&<p role="status">تم الحفظ.</p>}{(q.error||error)&&<p role="alert" className="m-error">تعذر الحفظ أو قراءة البيانات. راجع تطبيق تحديث قاعدة البيانات.</p>}
 <section className="m-card"><h2>إضافة دورة</h2><form action={saveCourse} className="m-form"><label>اسم الدورة<input name="title" required maxLength={250}/></label><label>الرابط المختصر (إنجليزي)<input name="slug" required pattern="[a-z0-9-]+"/></label><label>الوصف<textarea name="description"/></label><div className="m-grid"><label>الحالة<select name="status"><option value="Draft">مسودة</option><option value="Published">منشورة</option></select></label><label>الوصول<select name="access_level"><option value="account">أي حساب مسجل</option><option value="enrolled">المشتركون بالدورة فقط</option></select></label></div><button>إنشاء الدورة</button></form></section>
 {(courses.data??[]).map(course=><section className="m-card" key={course.id}><details><summary><strong>{course.title}</strong> — {course.status}</summary><form action={saveCourse} className="m-form"><input type="hidden" name="id" value={course.id}/><label>العنوان<input name="title" defaultValue={course.title} required/></label><label>الرابط المختصر<input name="slug" defaultValue={course.slug} required/></label><label>الوصف<textarea name="description" defaultValue={course.description}/></label><div className="m-grid"><label>الحالة<select name="status" defaultValue={course.status}><option>Draft</option><option>Published</option><option>Archived</option></select></label><label>الوصول<select name="access_level" defaultValue={course.access_level}><option value="account">كل حساب</option><option value="enrolled">المشترك فقط</option></select></label></div><button>حفظ الدورة</button></form></details>
 <h3>الوحدات ({(sections.data??[]).filter(x=>x.course_id===course.id).length})</h3>
 <form action={saveCourseSection} className="m-form"><input type="hidden" name="course_id" value={course.id}/><label>اسم الوحدة<input name="title" required/></label><label>الوصف<textarea name="description"/></label><label>الترتيب<input type="number" name="display_order" defaultValue="0"/></label><button>إضافة وحدة</button></form>
 {(sections.data??[]).filter(x=>x.course_id===course.id).map(section=><div className="m-card" key={section.id}><h4>{section.title}</h4><p>الدروس: {(lessons.data??[]).filter(x=>x.section_id===section.id).length}</p><form action={saveCourseLesson} className="m-form"><input type="hidden" name="section_id" value={section.id}/><label>عنوان الدرس<input name="title" required/></label><label>الوصف<textarea name="description"/></label><label>رابط فيديو خارجي (YouTube)<input name="external_video_url" type="url" placeholder="https://www.youtube.com/watch?v=..."/></label><label>معرّف ملف الوسائط (اختياري)<input name="asset_id" placeholder="UUID"/></label><label>المدة بالثواني<input name="duration_seconds" type="number" min="0"/></label><label><input type="checkbox" name="is_preview"/> درس معاينة</label><button>إضافة درس</button></form></div>)}
 </section>)}
 </>;
}
