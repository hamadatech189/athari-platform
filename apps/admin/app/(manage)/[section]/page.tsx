import {notFound} from 'next/navigation';
import Link from 'next/link';
import Image from 'next/image';
import {requireOwner,requirePermission,can} from '../../../lib/access';
import {checked,routes,type Kind} from '../../../lib/manage';
import {ContentList,Notice} from '../content-list';
import {taxonomy,homepage,series,episode,linkEpisode,updateEpisode,unlinkEpisodeContent,deleteEpisode,saveLive,assignAdminRole,createAdminInvite,revokeAdminInvite,saveAdminRole,savePlatformSettings,saveScholarProfile} from '../actions';
import {FilePicker} from '../file-picker';
import {MediaBulkUpload} from '../media-bulk-upload';
import {r2Config,signR2} from '../../../lib/r2-sign.mjs';

type Params=Record<string,string|string[]|undefined>;
type AdminAccountRow={
 id:string;email:string;display_name:string|null;role_slug:string|null;role_name:string|null;
 active:boolean;last_sign_in_at:string|null;created_at:string;
};
type AdminInvitationRow={
 id:string;email:string;role_name:string;created_at:string;expires_at:string;
 accepted_at:string|null;revoked_at:string|null;
};
const scalar=(v:string|string[]|undefined)=>typeof v==='string'?v:'';

function SeriesForm({r,cats,images}:{r?:Record<string,unknown>;cats:{id:string;name:string}[];images:{id:string;name:string}[]}){
 const s=(k:string)=>String(r?.[k]??'');
 return <form action={series} className="m-form"><input type="hidden" name="id" value={s('id')}/><label>العنوان<input name="title" defaultValue={s('title')} required/></label><label>الرابط المختصر<input name="slug" defaultValue={s('slug')}/></label><FilePicker field="cover_id" label="غلاف السلسلة" current={s('cover_id')} options={images} accept="image/jpeg,image/png,image/webp"/><label>الوصف<textarea name="description" defaultValue={s('description')}/></label><label>اسم الشيخ<input name="speaker" defaultValue={s('speaker')||'الشيخ إمام بن علي الأثري'} required/></label><label>التصنيف<select name="category_id" defaultValue={s('category_id')}><option value="">بدون تصنيف</option>{cats.map(x=><option key={x.id} value={x.id}>{x.name}</option>)}</select></label><div className="m-grid"><label>ترتيب العرض<input type="number" name="display_order" defaultValue={s('display_order')||'0'}/></label><label>البداية<input type="date" name="starts_on" defaultValue={s('starts_on')}/></label><label>النهاية<input type="date" name="ends_on" defaultValue={s('ends_on')}/></label></div>{r&&<label>الحالة<select name="status" defaultValue={s('status')}><option value="Draft">مسودة</option><option value="Published">منشور</option></select></label>}<button>{r?'حفظ السلسلة':'إنشاء مسودة'}</button></form>;
}

async function MediaPage({sp}:{sp:Params}){
 const identity=await requirePermission('media.manage');
 const {c,role}=identity;
 const q=scalar(sp.q).trim().slice(0,120);
 const status=['Ready','Queued','Processing','Failed','Uploaded'].includes(scalar(sp.status))?scalar(sp.status):'';
 const provider=['supabase','r2','youtube'].includes(scalar(sp.provider))?scalar(sp.provider):'';
 let query=c.from('media_assets').select('id,object_path,mime_type,size_bytes,status,provider,bucket,created_at,width,height,duration_seconds').order('created_at',{ascending:false}).limit(200);
 if(q)query=query.ilike('object_path',`%${q.replace(/[%_,]/g,' ').slice(0,80)}%`);
 if(status)query=query.eq('status',status);
 if(provider)query=query.eq('provider',provider);
 const rows=checked(await query)??[];
 const usageResult=rows.length?await c.rpc('admin_media_usage',{p_assets:rows.map(x=>x.id)}):{data:[],error:null};
 const usage=(usageResult.error?[]:(usageResult.data??[])) as {asset_id:string;reference_type:string;reference_id:string|null;title:string;href:string}[];
 const quota=role==='OWNER'?await c.rpc('r2_storage_usage'):null;
 const previews=await Promise.all(rows.map(async asset=>{
  if(asset.provider==='youtube')return `https://i.ytimg.com/vi/${asset.object_path}/hqdefault.jpg`;
  if(asset.provider==='r2'){
   try{const cfg=r2Config();return cfg.bucket===asset.bucket?signR2({...cfg,path:asset.object_path,expires:300}):null;}catch{return null;}
  }
  if(asset.provider==='supabase'){
   const {data,error}=await c.storage.from(asset.bucket).createSignedUrl(asset.object_path,300);
   return error?null:data.signedUrl;
  }
  return null;
 }));
 return <><h1>مكتبة الوسائط</h1><p>إدارة الملفات المسجلة، معاينة الملفات المسموح بها، والاطلاع على المواد التي تستخدم كل ملف. لا يتوفر حذف مباشر هنا لحماية الملفات المرتبطة بالمحتوى.</p>
 <MediaBulkUpload/>
 <section className="m-card"><h2>البحث والتصفية</h2><form method="get" action="/media" className="m-form"><label>اسم الملف أو مساره<input name="q" defaultValue={q} maxLength={120} placeholder="ابحث باسم الملف..."/></label><div className="m-grid"><label>الحالة<select name="status" defaultValue={status}><option value="">كل الحالات</option>{['Ready','Queued','Processing','Failed','Uploaded'].map(x=><option key={x} value={x}>{x}</option>)}</select></label><label>مزود التخزين<select name="provider" defaultValue={provider}><option value="">كل المزودين</option><option value="supabase">Supabase</option><option value="r2">R2</option><option value="youtube">YouTube</option></select></label></div><div className="m-actions"><button type="submit">تطبيق الفلاتر</button><Link href="/media">مسح البحث</Link></div></form></section>
 {quota&&!quota.error&&<p>المساحة المحجوزة على R2: {(Number(quota.data)/1000000000).toFixed(3)} من 8 GB.</p>}
 <div className="m-card m-table"><p>عدد الملفات المعروضة: {rows.length} (بحد أقصى 200 نتيجة)</p><table><thead><tr><th>معاينة</th><th>الملف</th><th>المزود والنوع</th><th>الحجم والأبعاد</th><th>الحالة</th><th>الاستخدام</th></tr></thead><tbody>{rows.map((x,i)=>{const refs=usage.filter(r=>r.asset_id===x.id);const preview=previews[i];return <tr key={x.id}><td>{preview&&x.mime_type.startsWith('image/')?<a href={preview} target="_blank" rel="noreferrer"><Image src={preview} alt="معاينة الملف" width={76} height={76} unoptimized style={{width:76,height:76,objectFit:'cover',borderRadius:8}}/></a>:x.provider==='youtube'&&preview?<a href={`https://www.youtube.com/watch?v=${x.object_path}`} target="_blank" rel="noreferrer"><Image src={preview} alt="صورة فيديو YouTube" width={76} height={56} unoptimized style={{width:76,height:56,objectFit:'cover',borderRadius:8}}/></a>:preview?<a href={preview} target="_blank" rel="noreferrer">فتح معاينة الملف</a>:<span>—</span>}</td><td><strong>{x.object_path}</strong><small dir="ltr">{new Date(x.created_at).toLocaleString('ar-EG')}</small></td><td>{x.provider}<small dir="ltr">{x.mime_type}</small></td><td>{x.size_bytes==null?'خارجي':`${(Number(x.size_bytes)/1048576).toFixed(2)} MB`}{x.width&&x.height?<small dir="ltr">{x.width} × {x.height}</small>:null}{x.duration_seconds?<small>{Math.round(Number(x.duration_seconds))} ثانية</small>:null}</td><td>{x.status}</td><td>{refs.length?<details><summary>{refs.length} ارتباط</summary><ul>{refs.map((r,j)=><li key={`${r.reference_type}-${r.reference_id??j}`}><span>{r.reference_type}: </span><a href={r.href}>{r.title}</a></li>)}</ul></details>:<span>غير مستخدم حسب العلاقات المسجلة</span>}</td></tr>;})}</tbody></table>{!rows.length&&<p>لا توجد ملفات تطابق البحث.</p>}{usageResult.error&&<p className="m-error">تعذر تحميل علاقات الملفات. تأكد من تنفيذ تحديث قاعدة بيانات المرحلة السادسة.</p>}</div></>;
}
async function SeriesPage({sp}:{sp:Params}){
 const identity=await requirePermission('series.manage');
 const {c,role,user}=identity;
 let q=c.from('scientific_series').select('*').is('deleted_at',null).order('display_order').limit(100);
 if(role==='PUBLISHER'&&!can(identity,'content.edit_all'))q=q.eq('created_by',user.id);
 const rows=checked(await q)??[];
 const cats=checked(await c.from('categories').select('id,name').order('name'))??[];
 let imageQuery=c.from('media_assets').select('id,object_path').eq('status','Ready').in('mime_type',['image/jpeg','image/png','image/webp']).limit(100);
 if(role==='PUBLISHER'&&!can(identity,'content.edit_all'))imageQuery=imageQuery.eq('created_by',user.id);
 const images=(checked(await imageQuery)??[]).map(x=>({id:String(x.id),name:String(x.object_path)}));
 const episodes=rows.length?checked(await c.from('series_episodes').select('id,series_id,title,position').in('series_id',rows.map(x=>x.id)).order('position').limit(500))??[]:[];
 const materials=checked(await c.from('content_items').select('id,title').is('deleted_at',null).order('title').limit(200))??[];
 const links=episodes.length?checked(await c.from('episode_content').select('episode_id,content_id').in('episode_id',episodes.map(x=>x.id)))??[]:[];
 return <><h1>السلاسل العلمية</h1><Notice params={sp}/><details className="m-card"><summary>إنشاء سلسلة جديدة</summary><SeriesForm cats={cats} images={images}/></details>{rows.map(r=><details className="m-card" key={r.id}><summary>{r.title} — {r.status}</summary><SeriesForm r={r} cats={cats} images={images}/><h2>الحلقات</h2>{episodes.filter(e=>e.series_id===r.id).map(e=>{const episodeLinks=links.filter(l=>l.episode_id===e.id);return <div className="m-card" key={e.id}><form className="m-form" action={updateEpisode}><input type="hidden" name="episode_id" value={e.id}/><div className="m-grid"><label>عنوان الحلقة<input name="title" defaultValue={e.title} required maxLength={500}/></label><label>ترتيب الحلقة<input type="number" name="position" min="1" max="100000" defaultValue={e.position} required/></label></div><button>حفظ بيانات الحلقة</button></form><h3>المواد المرتبطة</h3>{episodeLinks.length?episodeLinks.map(l=><div className="m-actions" key={`${l.episode_id}-${l.content_id}`}><span>{materials.find(m=>m.id===l.content_id)?.title??'مادة مرتبطة'}</span><form action={unlinkEpisodeContent}><input type="hidden" name="episode_id" value={e.id}/><input type="hidden" name="content_id" value={l.content_id}/><button type="submit">فك الارتباط</button></form></div>):<p>لا توجد مواد مرتبطة.</p>}<form className="m-form" action={linkEpisode}><input type="hidden" name="episode_id" value={e.id}/><label>ربط مادة<select name="content_id" required><option value="">اختر المادة</option>{materials.filter(m=>!episodeLinks.some(l=>l.content_id===m.id)).map(m=><option key={m.id} value={m.id}>{m.title}</option>)}</select></label><button>ربط</button></form>{episodeLinks.length===0&&<form className="m-form" action={deleteEpisode}><input type="hidden" name="episode_id" value={e.id}/><label>اكتب نعم لحذف الحلقة<input name="confirm" required/></label><button type="submit">حذف الحلقة الفارغة</button></form>}</div>})}<form className="m-form m-card" action={episode}><input type="hidden" name="series_id" value={r.id}/><label>عنوان الحلقة<input name="title" required/></label><label>الترتيب<input type="number" name="position" min="1" required/></label><button>إضافة حلقة</button></form></details>)}{!rows.length&&<p>لا توجد سلاسل.</p>}</>;
}

async function TaxonomyPage({section,sp}:{section:'categories'|'tags';sp:Params}){
 const {c}=await requirePermission('taxonomy.manage');
 const rows=checked(await c.from(section).select('*').order('name').limit(500))??[];
 const images=section==='categories'?(checked(await c.from('media_assets').select('id,object_path').eq('status','Ready').in('mime_type',['image/jpeg','image/png','image/webp']).limit(100))??[]).map(x=>({id:String(x.id),name:String(x.object_path)})):[];
 const parentOptions=section==='categories'?rows as {id:string;name:string;parent_id:string|null}[]:[];
 return <><h1>{section==='categories'?'التصنيفات':'الكلمات المفتاحية'}</h1><Notice params={sp}/><form action={taxonomy} className="m-form m-card"><input type="hidden" name="table" value={section}/><label>الاسم<input name="name" required/></label>{section==='categories'&&<><label>التصنيف الأب (اختياري)<select name="parent_id" defaultValue=""><option value="">تصنيف رئيسي</option>{parentOptions.map(x=><option key={x.id} value={x.id}>{x.name}</option>)}</select></label><label>الرابط المختصر<input name="slug"/></label><FilePicker field="cover_id" label="صورة التصنيف" current="" options={images} accept="image/jpeg,image/png,image/webp"/></>}<button>إضافة</button></form>{rows.map(x=><form key={x.id} className="m-form m-card" action={taxonomy}><input type="hidden" name="table" value={section}/><input type="hidden" name="id" value={x.id}/><label>الاسم<input name="name" defaultValue={x.name} required/></label>{section==='categories'&&<><label>التصنيف الأب<select name="parent_id" defaultValue={x.parent_id??''}><option value="">تصنيف رئيسي</option>{parentOptions.filter(p=>p.id!==x.id).map(p=><option key={p.id} value={p.id}>{p.name}</option>)}</select></label><label>الرابط المختصر<input name="slug" defaultValue={x.slug}/></label><FilePicker field="cover_id" label="صورة التصنيف" current={x.cover_id??''} options={images} accept="image/jpeg,image/png,image/webp"/></>}<button>حفظ التعديل</button></form>)}</>;
}

type LearningOverview={
 total_students:number;enrolled_students:number;active_enrollments:number;completed_enrollments:number;
 total_courses:number;published_courses:number;total_assessments:number;submitted_attempts:number;
 graded_attempts:number;average_assessment_score:number|null;students_with_activity_30d:number;
};
type CoursePerformanceRow={course_id:string;course_title:string;course_status:string;enrollment_count:number;active_enrollments:number;completed_enrollments:number;lessons_count:number;completed_lesson_records:number;average_progress:number;last_enrollment:string|null};
type AssessmentPerformanceRow={assessment_id:string;assessment_title:string;assessment_type:string;assessment_status:string;attempt_count:number;submitted_count:number;graded_count:number;passed_count:number;average_score:number|null;pass_rate:number|null;latest_attempt:string|null};

async function ReportsPage(){
 const {c}=await requirePermission('users.view');
 const [overviewResult,coursesResult,assessmentsResult]=await Promise.all([
  c.rpc('admin_learning_overview'),
  c.rpc('admin_course_performance_report'),
  c.rpc('admin_assessment_performance_report')
 ]);
 const overview=((checked(overviewResult)??[]) as LearningOverview[])[0];
 const courses=(checked(coursesResult)??[]) as CoursePerformanceRow[];
 const assessments=(checked(assessmentsResult)??[]) as AssessmentPerformanceRow[];
 const n=(v:number|null|undefined)=>v===null||v===undefined?'—':Number(v).toLocaleString('ar-EG');
 const pct=(v:number|null|undefined)=>v===null||v===undefined?'—':`${Number(v).toLocaleString('ar-EG')}%`;
 const date=(v:string|null)=>v?new Date(v).toLocaleDateString('ar-EG'):'—';
 const cards: [string,string][] = overview?[
  ['إجمالي الطلاب',n(overview.total_students)],['طلاب لديهم تسجيلات',n(overview.enrolled_students)],
  ['نشاط خلال آخر 30 يومًا',n(overview.students_with_activity_30d)],['الدورات المنشورة',`${n(overview.published_courses)} / ${n(overview.total_courses)}`],
  ['التسجيلات النشطة',n(overview.active_enrollments)],['التسجيلات المكتملة',n(overview.completed_enrollments)],
  ['الاختبارات',n(overview.total_assessments)],['محاولات تم تسليمها',n(overview.submitted_attempts)],
  ['محاولات تم تصحيحها',n(overview.graded_attempts)],['متوسط درجات الاختبارات',pct(overview.average_assessment_score)]
 ]:[];
 return <><h1>التقارير والتحليلات التعليمية</h1><p className="m-muted">مؤشرات متابعة الطلاب والدورات والاختبارات. البيانات تُقرأ من قاعدة البيانات مباشرة.</p>
 <section className="m-card"><div className="m-actions"><h2>تصدير التقارير</h2><Link href="/reports/export?type=students">تصدير الطلاب CSV</Link><Link href="/reports/export?type=courses">تصدير الدورات CSV</Link><Link href="/reports/export?type=assessments">تصدير الاختبارات CSV</Link></div><p className="m-muted">ملفات CSV بترميز UTF-8 مع BOM لفتحها في Excel. التصدير يقتصر على بيانات التقارير المسموح بعرضها.</p></section>
 <section className="m-card"><h2>مؤشرات عامة</h2>{overview?<div className="m-grid">{cards.map(([label,value])=><div className="m-card" key={label}><small className="m-muted">{label}</small><h2>{value}</h2></div>)}</div>:<p>تعذر تحميل المؤشرات. تأكد من تطبيق Migration التحليلات.</p>}</section>
 <section className="m-card m-table"><h2>أداء الدورات</h2><table><thead><tr><th>الدورة</th><th>الحالة</th><th>التسجيلات</th><th>نشطة</th><th>مكتملة</th><th>عدد الدروس</th><th>متوسط تقدم المسجلين</th><th>آخر تسجيل</th></tr></thead><tbody>{courses.map(x=><tr key={x.course_id}><td>{x.course_title}</td><td>{x.course_status}</td><td>{n(x.enrollment_count)}</td><td>{n(x.active_enrollments)}</td><td>{n(x.completed_enrollments)}</td><td>{n(x.lessons_count)}</td><td>{pct(x.average_progress)}</td><td>{date(x.last_enrollment)}</td></tr>)}</tbody></table>{!courses.length&&<p>لا توجد بيانات دورات.</p>}</section>
 <section className="m-card m-table"><h2>أداء الامتحانات والاختبارات</h2><table><thead><tr><th>الاختبار</th><th>النوع</th><th>الحالة</th><th>المحاولات</th><th>تم التسليم</th><th>تم التصحيح</th><th>ناجحون</th><th>متوسط الدرجات</th><th>نسبة النجاح</th><th>آخر محاولة</th></tr></thead><tbody>{assessments.map(x=><tr key={x.assessment_id}><td>{x.assessment_title}</td><td>{x.assessment_type}</td><td>{x.assessment_status}</td><td>{n(x.attempt_count)}</td><td>{n(x.submitted_count)}</td><td>{n(x.graded_count)}</td><td>{n(x.passed_count)}</td><td>{pct(x.average_score)}</td><td>{pct(x.pass_rate)}</td><td>{date(x.latest_attempt)}</td></tr>)}</tbody></table>{!assessments.length&&<p>لا توجد بيانات اختبارات.</p>}</section>
 </>;
}

type StudentReportRow={
 user_id:string;email:string;display_name:string;enrolled_courses:number;completed_courses:number;
 lessons_total:number;lessons_completed:number;progress_percent:number;assessment_attempts:number;
 graded_assessments:number;average_score:number|null;latest_activity:string|null;total_rows:number;
};
type StudentCourseRow={course_id:string;course_title:string;enrollment_status:string;enrolled_at:string;completed_at:string|null;lessons_total:number;lessons_completed:number;progress_percent:number};
type StudentAssessmentRow={attempt_id:string;assessment_title:string;assessment_type:string;attempt_status:string;started_at:string;submitted_at:string|null;score:number|null;max_score:number|null;percentage:number|null;passed:boolean|null};

async function UsersPage({sp}:{sp:Params}){
 const {c}=await requirePermission('users.view');
 const q=scalar(sp.q).trim().slice(0,120);
 const page=Math.max(1,Math.min(10000,Number.parseInt(scalar(sp.page)||'1',10)||1));
 const limit=50,offset=(page-1)*limit;
 const reportResult=await c.rpc('admin_student_learning_report',{p_query:q,p_limit:limit,p_offset:offset});
 const rows=(checked(reportResult)??[]) as StudentReportRow[];
 const total=Number(rows[0]?.total_rows??0);
 const pages=Math.max(1,Math.ceil(total/limit));
 const studentId=scalar(sp.student);
 const validStudent=/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(studentId);
 let courses:StudentCourseRow[]=[],attempts:StudentAssessmentRow[]=[];
 if(validStudent){
  const [courseResult,assessmentResult]=await Promise.all([
   c.rpc('admin_student_course_detail',{p_user_id:studentId}),
   c.rpc('admin_student_assessment_detail',{p_user_id:studentId})
  ]);
  courses=(checked(courseResult)??[]) as StudentCourseRow[];
  attempts=(checked(assessmentResult)??[]) as StudentAssessmentRow[];
 }
 let selected=rows.find(x=>x.user_id===studentId);
 if(validStudent){
  const selectedResult=await c.rpc('admin_student_learning_report',{p_query:studentId,p_limit:1,p_offset:0});
  selected=((checked(selectedResult)??[]) as StudentReportRow[])[0]??selected;
 }
 const fmt=(v:string|null)=>v?new Date(v).toLocaleString('ar-EG'):'—';
 return <><h1>إدارة الطلاب ومتابعة التعلم</h1><Notice params={sp}/>
 <section className="m-card"><h2>البحث عن طالب</h2><form method="get" action="/users" className="m-form"><label>الاسم أو البريد الإلكتروني<input name="q" defaultValue={q} maxLength={120} placeholder="اكتب اسم الطالب أو بريده"/></label><button type="submit">بحث</button>{q&&<Link href="/users">إلغاء البحث</Link>}</form><p className="m-muted">يعرض التقرير أحدث {limit} طالبًا في كل صفحة، مع ملخص الدورات والتقدم والاختبارات.</p></section>
 <section className="m-card m-table"><h2>ملخص الطلاب</h2><p>عدد النتائج: {total.toLocaleString('ar-EG')}</p><table><thead><tr><th>الطالب</th><th>الدورات المسجل بها</th><th>دورات مكتملة</th><th>الدروس المكتملة</th><th>نسبة الإنجاز</th><th>محاولات الاختبارات</th><th>متوسط الدرجات</th><th>آخر نشاط</th><th>التفاصيل</th></tr></thead><tbody>{rows.map(x=><tr key={x.user_id}><td><strong>{x.display_name||'بدون اسم'}</strong><small dir="ltr">{x.email}</small></td><td>{x.enrolled_courses}</td><td>{x.completed_courses}</td><td>{x.lessons_completed} / {x.lessons_total}</td><td><strong>{Number(x.progress_percent).toLocaleString('ar-EG')}%</strong></td><td>{x.assessment_attempts}</td><td>{x.average_score===null?'—':`${Number(x.average_score).toLocaleString('ar-EG')}%`}</td><td>{fmt(x.latest_activity)}</td><td><Link href={`/users?student=${x.user_id}${q?`&q=${encodeURIComponent(q)}`:''}`}>عرض الملف</Link></td></tr>)}</tbody></table>{!rows.length&&<p>لا توجد نتائج مطابقة.</p>}
 <div className="m-actions"><span>الصفحة {page} من {pages}</span>{page>1&&<Link href={`/users?page=${page-1}${q?`&q=${encodeURIComponent(q)}`:''}`}>السابقة</Link>}{page<pages&&<Link href={`/users?page=${page+1}${q?`&q=${encodeURIComponent(q)}`:''}`}>التالية</Link>}</div></section>
 {validStudent&&<section className="m-card"><h2>ملف تعلم الطالب</h2>{selected?<p><strong>{selected.display_name||'بدون اسم'}</strong> — <span dir="ltr">{selected.email}</span></p>:<p className="m-muted">عرض تفاصيل التعلم للحساب المحدد.</p>}
 <h3>الدورات والتقدم</h3><div className="m-table"><table><thead><tr><th>الدورة</th><th>الحالة</th><th>الدروس المكتملة</th><th>نسبة الإنجاز</th><th>تاريخ التسجيل</th><th>تاريخ الإكمال</th></tr></thead><tbody>{courses.map(x=><tr key={x.course_id}><td>{x.course_title}</td><td>{x.enrollment_status}</td><td>{x.lessons_completed} / {x.lessons_total}</td><td>{Number(x.progress_percent).toLocaleString('ar-EG')}%</td><td>{fmt(x.enrolled_at)}</td><td>{fmt(x.completed_at)}</td></tr>)}</tbody></table>{!courses.length&&<p>لا توجد تسجيلات دورات لهذا الطالب.</p>}</div>
 <h3>سجل الامتحانات والاختبارات</h3><div className="m-table"><table><thead><tr><th>الاختبار</th><th>النوع</th><th>الحالة</th><th>الدرجة</th><th>النسبة</th><th>النجاح</th><th>تاريخ البدء</th><th>التسليم</th></tr></thead><tbody>{attempts.map(x=><tr key={x.attempt_id}><td>{x.assessment_title}</td><td>{x.assessment_type}</td><td>{x.attempt_status}</td><td>{x.score===null?'—':`${x.score} / ${x.max_score??'—'}`}</td><td>{x.percentage===null?'—':`${Number(x.percentage).toLocaleString('ar-EG')}%`}</td><td>{x.passed===null?'قيد المراجعة':x.passed?'ناجح':'لم يجتز'}</td><td>{fmt(x.started_at)}</td><td>{fmt(x.submitted_at)}</td></tr>)}</tbody></table>{!attempts.length&&<p>لا توجد محاولات امتحانات لهذا الطالب.</p>}</div><p><Link href={`/users${q?`?q=${encodeURIComponent(q)}`:''}`}>العودة لقائمة الطلاب</Link></p></section>}
 </>;
}

async function AdministratorsPage({sp}:{sp:Params}){
 const identity=await requirePermission('admins.manage');
 const {c,role}=identity;
 const isOwner=role==='OWNER';
 const accounts=(checked(await c.rpc('admin_team_accounts'))??[]) as AdminAccountRow[];
 const roles=isOwner?((checked(await c.rpc('admin_roles_catalog'))??[]) as AdminRoleRow[]):[];
 const invitations=(checked(await c.rpc('admin_invitation_list'))??[]) as AdminInvitationRow[];
 const inviteToken=scalar(sp.invite);
 const assignable=roles.filter(r=>r.assignable&&r.slug!=='owner');
 return <><h1>فريق إدارة المنصة</h1><Notice params={sp}/>
 {!isOwner&&<section className="m-card"><h2>صلاحية عرض فريق الإدارة</h2><p>يمكنك الاطلاع على أعضاء الفريق والدعوات، لكن إنشاء الدعوات وتغيير الأدوار وتفعيل أو تعطيل المسؤولين متاح لمالك المنصة فقط.</p></section>}
 {isOwner&&inviteToken&&<section className="m-card"><h2>رابط الدعوة جاهز</h2><p>انسخ الرابط وأرسله للشخص المقصود عبر قناة آمنة. لا يتم إرسال بريد تلقائي في هذه المرحلة.</p><code dir="ltr">{`/accept-invite?token=${inviteToken}`}</code><p><Link href={`/accept-invite?token=${inviteToken}`}>فتح صفحة قبول الدعوة</Link></p><p className="m-muted">الرابط صالح لمدة 7 أيام ويُستخدم مرة واحدة. لا تشارك الرابط إلا مع صاحب البريد المحدد.</p></section>}
 {isOwner&&<section className="m-card"><h2>دعوة مسؤول جديد</h2><form className="m-form" action={createAdminInvite}><label>البريد الإلكتروني<input type="email" name="email" required maxLength={254}/></label><label>الدور<select name="role_id" required><option value="">اختر الدور</option>{assignable.map(r=><option key={r.id} value={r.id}>{r.name}</option>)}</select></label><button>إنشاء رابط دعوة</button></form><p className="m-muted">لا توجد خدمة بريد مرتبطة في المشروع حاليًا؛ لذلك ينشئ النظام رابط دعوة آمنًا لتشاركه يدويًا.</p></section>}
 <section className="m-card"><h2>المسؤولون الحاليون</h2><div className="m-table"><table><thead><tr><th>الاسم</th><th>البريد</th><th>الدور</th><th>الحالة</th><th>آخر دخول</th><th>تعديل الإسناد</th></tr></thead><tbody>{accounts.map(a=><tr key={a.id}><td>{a.display_name||'—'}</td><td>{a.email}</td><td>{a.role_name??a.role_slug??'—'}</td><td>{a.active?'نشط':'موقوف'}</td><td>{a.last_sign_in_at?new Date(a.last_sign_in_at).toLocaleString('ar-EG'):'—'}</td><td>{a.role_slug==='owner'?<strong>محمي</strong>:isOwner?<form action={assignAdminRole} className="m-form"><input type="hidden" name="user_id" value={a.id}/><select name="role_id" defaultValue={roles.find(r=>r.slug===a.role_slug)?.id??''} required>{assignable.map(r=><option key={r.id} value={r.id}>{r.name}</option>)}</select><select name="active" defaultValue={a.active?'true':'false'}><option value="true">تفعيل</option><option value="false">تعطيل</option></select><button>حفظ</button></form>:<span>للقراءة فقط</span>}</td></tr>)}</tbody></table>{!accounts.length&&<p>لا يوجد مسؤولون مسجلون.</p>}</div></section>
 <section className="m-card"><h2>الدعوات</h2><div className="m-table"><table><thead><tr><th>البريد</th><th>الدور</th><th>تاريخ الإنشاء</th><th>الانتهاء</th><th>الحالة</th><th>الإجراء</th></tr></thead><tbody>{invitations.map(i=><tr key={i.id}><td>{i.email}</td><td>{i.role_name}</td><td>{new Date(i.created_at).toLocaleString('ar-EG')}</td><td>{new Date(i.expires_at).toLocaleString('ar-EG')}</td><td>{i.accepted_at?'مقبولة':i.revoked_at?'ملغاة':new Date(i.expires_at)<new Date()?'منتهية':'معلقة'}</td><td>{isOwner&&!i.accepted_at&&!i.revoked_at&&new Date(i.expires_at)>new Date()&&<form action={revokeAdminInvite}><input type="hidden" name="id" value={i.id}/><button>إلغاء الدعوة</button></form>}{!isOwner?'للقراءة فقط':null}</td></tr>)}</tbody></table>{!invitations.length&&<p>لا توجد دعوات.</p>}</div></section></>;
}

type AdminRoleRow={id:string;slug:string;name:string;description:string;is_system:boolean;assignable:boolean;permissions:string[]};
type PermissionRow={permission_key:string;label:string;group_name:string};
const RoleForm=({r,groups,delegablePermissions}:{r?:AdminRoleRow;groups:string[];delegablePermissions:PermissionRow[]})=><form action={saveAdminRole} className="m-form m-card"><input type="hidden" name="id" value={r?.id??''}/>{!r&&<label>معرّف الدور بالإنجليزية (اختياري)<input name="slug" placeholder="custom-editor"/></label>}<label>اسم الدور<input name="name" defaultValue={r?.name??''} required/></label><label>الوصف<textarea name="description" defaultValue={r?.description??''}/></label>{groups.map(group=><fieldset key={group}><legend>{group}</legend>{delegablePermissions.filter(p=>p.group_name===group).map(p=><label key={p.permission_key}><input type="checkbox" name="permissions" value={p.permission_key} defaultChecked={r?.permissions.includes(p.permission_key)??false}/>{p.label} <small dir="ltr">{p.permission_key}</small></label>)}</fieldset>)}<button>{r?'حفظ صلاحيات الدور':'إنشاء دور مخصص'}</button></form>;

async function RolesPage({sp}:{sp:Params}){
 const {c}=await requireOwner();
 const roles=(checked(await c.rpc('admin_roles_catalog'))??[]) as AdminRoleRow[];
 const permissions=(checked(await c.rpc('admin_permission_catalog'))??[]) as PermissionRow[];
 const delegablePermissions=permissions.filter(p=>!['admins.manage','roles.manage','settings.manage','operations.manage'].includes(p.permission_key));
 const groups=[...new Set(delegablePermissions.map(p=>p.group_name))];
 const editable=roles.filter(r=>r.slug!=='owner');
 return <><h1>الأدوار والصلاحيات</h1><Notice params={sp}/><p>لا يمكن إنشاء دور بديل للمالك أو تفويض صلاحيات إدارة الأدوار وفريق الإدارة والإعدادات والتشغيل إلى الأدوار المخصصة.</p><section className="m-card"><h2>إنشاء دور مخصص</h2><RoleForm groups={groups} delegablePermissions={delegablePermissions}/></section><h2>الأدوار الحالية</h2>{editable.map(r=><details className="m-card" key={r.id}><summary>{r.name} — {r.is_system?'دور أساسي':'دور مخصص'}</summary><RoleForm r={r} groups={groups} delegablePermissions={delegablePermissions}/></details>)}</>;
}

async function AuditPage(){
 const {c}=await requirePermission('audit.view');
 const rows=checked(await c.from('audit_logs').select('*').order('created_at',{ascending:false}).limit(100))??[];
 return <><h1>سجل النشاط</h1><p>أحدث 100 عملية مسجلة؛ للقراءة فقط.</p>{rows.map(x=><details className="m-card" key={x.id}><summary>{x.action} — {x.table_name} — {new Date(x.created_at).toLocaleString('ar-EG')}</summary><p>المسؤول: {x.actor_id??'النظام'}</p><pre className="m-pre">{JSON.stringify({before:x.old_data,after:x.new_data},null,2)}</pre></details>)}{!rows.length&&<p>لا توجد عمليات مسجلة.</p>}</>;
}

async function SettingsPage({sp}:{sp:Params}){
 const {c}=await requireOwner();
 const [setting,liveRow,seoRow,registrationRow,scholarRow,imageRows]=await Promise.all([
  c.from('site_settings').select('value').eq('key','homepage_sections').maybeSingle(),
  c.from('site_settings').select('value').eq('key','live_stream').maybeSingle(),
  c.from('site_settings').select('value').eq('key','site_seo').maybeSingle(),
  c.from('site_settings').select('value').eq('key','registration_settings').maybeSingle(),
  c.from('site_settings').select('value').eq('key','scholar_profile').maybeSingle(),
  c.from('media_assets').select('id,object_path,mime_type,status').in('mime_type',['image/jpeg','image/png','image/webp']).eq('status','Ready').in('provider',['supabase','r2']).order('created_at',{ascending:false}).limit(200)
 ]);
 if(setting.error||liveRow.error||seoRow.error||registrationRow.error||scholarRow.error||imageRows.error)throw new Error('تعذر تحميل إعدادات المنصة');
 const live=liveRow.data?.value as {id?:string;title?:string;active?:boolean}|null;
 const seo=(seoRow.data?.value??{}) as {title?:string;description?:string;keywords?:string[]};
 const registration=(registrationRow.data?.value??{}) as {enabled?:boolean};
 const scholar=(scholarRow.data?.value??{}) as {name?:string;title?:string;short_bio?:string;biography?:string;portrait_id?:string};
 const imageOptions=(imageRows.data??[]).map(x=>({id:x.id,name:x.object_path.split('/').pop()||x.id}));
 const keys=Array.isArray(setting.data?.value)?setting.data.value.join(','):'audio,video,books,transcripts,series,clips,fatwas';
 return <><h1>إعدادات المنصة</h1><Notice params={sp}/>
 <section className="m-card"><h2>الملف التعريفي للشيخ</h2><p>تظهر هذه البيانات في الصفحة الرئيسية. أضف المعلومات الموثقة فقط، وارفع الصورة أولًا من مكتبة الوسائط ثم اخترها هنا.</p><form className="m-form" action={saveScholarProfile}>
 <label>الاسم<input name="name" defaultValue={scholar.name??'الشيخ إمام بن علي الأثري'} maxLength={150} required/></label>
 <label>الصفة أو التعريف المختصر<input name="title" defaultValue={scholar.title??''} maxLength={150}/></label>
 <label>نبذة مختصرة<textarea name="short_bio" defaultValue={scholar.short_bio??''} maxLength={600}/></label>
 <label>السيرة أو النبذة الموسعة<textarea name="biography" defaultValue={scholar.biography??''} maxLength={12000}/></label>
 <FilePicker field="portrait_id" label="الصورة الشخصية" current={scholar.portrait_id??''} options={imageOptions} accept="image/jpeg,image/png,image/webp"/>
 <button>حفظ الملف التعريفي</button></form></section>
 <section className="m-card"><h2>إعدادات SEO الرئيسية</h2><form className="m-form" action={savePlatformSettings}><label>عنوان المنصة في نتائج البحث<input name="seo_title" defaultValue={seo.title??'تراث الشيخ إمام بن علي الأثري'} maxLength={120} required/></label><label>الوصف العام لمحركات البحث<textarea name="seo_description" defaultValue={seo.description??'منصة لحفظ ونشر التراث العلمي والدعوي للشيخ إمام بن علي الأثري.'} maxLength={220} minLength={20} required/></label><label>الكلمات المفتاحية (افصل بينها بفاصلة)<input name="seo_keywords" defaultValue={Array.isArray(seo.keywords)?seo.keywords.join(', '):''} maxLength={1000}/></label><label><input type="checkbox" name="registration_enabled" defaultChecked={registration.enabled!==false}/> السماح بإنشاء حسابات جديدة</label><p>عند إيقاف التسجيل، لن يتمكن الزوار الجدد من إنشاء حساب، وتظل الحسابات الحالية قادرة على تسجيل الدخول.</p><button>حفظ إعدادات SEO والتسجيل</button></form></section><section className="m-card"><h2>ترتيب مجموعات الصفحة الرئيسية</h2><form className="m-form" action={homepage}><p>اكتب رموز الأقسام المراد عرض أحدث موادها بالترتيب، وافصل بينها بفاصلة إنجليزية. حذف رمز يخفي مجموعة أحدث المواد فقط ولا يحذف القسم أو محتواه.</p><p dir="ltr">audio, video, books, transcripts, series, clips, fatwas</p><label>ترتيب مجموعات الصفحة الرئيسية<input name="sections" defaultValue={keys}/></label><button>حفظ إعدادات العرض</button></form></section><section className="m-card"><h2>البث المباشر</h2><form action={saveLive} className="m-form"><label>عنوان البث<input name="title" defaultValue={live?.title??''}/></label><label>رابط YouTube<input name="url" type="url" defaultValue={live?.id?`https://www.youtube.com/watch?v=${live.id}`:''}/></label><label><input type="checkbox" name="active" defaultChecked={live?.active??false}/> إتاحة البث على المنصة</label><button>حفظ إعدادات البث</button></form></section></>;
}

export default async function Page({params,searchParams}:{params:Promise<{section:string}>;searchParams:Promise<Params>}){
 const {section}=await params;const sp=await searchParams;
 if(Object.hasOwn(routes,section))return <ContentList params={sp} kind={routes[section as keyof typeof routes] as Kind}/>;
 if(section==='media')return <MediaPage sp={sp}/>;
 if(section==='series')return <SeriesPage sp={sp}/>;
 if(section==='categories'||section==='tags')return <TaxonomyPage section={section} sp={sp}/>;
 if(section==='users')return <UsersPage sp={sp}/>;
 if(section==='reports')return <ReportsPage/>;
 if(section==='administrators')return <AdministratorsPage sp={sp}/>;
 if(section==='roles')return <RolesPage sp={sp}/>;
 if(section==='audit-logs')return <AuditPage/>;
 if(section==='settings')return <SettingsPage sp={sp}/>;
 notFound();
}
