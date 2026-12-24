import {requirePermission} from '../../../../lib/access';

type Row=Record<string,unknown>;
const csvCell=(value:unknown)=>{
 const text=value===null||value===undefined?'':value instanceof Date?value.toISOString():String(value);
 return `"${text.replace(/"/g,'""')}"`;
};
const makeCsv=(headers:string[],rows:Row[],keys:string[])=>{
 const lines=[headers.map(csvCell).join(',')];
 for(const row of rows) lines.push(keys.map(key=>csvCell(row[key])).join(','));
 return '\\uFEFF'+lines.join('\\r\\n');
};

export async function GET(request:Request){
 const {c}=await requirePermission('users.view');
 const url=new URL(request.url);
 const type=url.searchParams.get('type')??'';
 let headers:string[]=[];
 let keys:string[]=[];
 let rows:Row[]=[];
 let filename='athari-report.csv';

 if(type==='students'){
  headers=['معرف الطالب','البريد الإلكتروني','اسم الطالب','الدورات المسجل بها','الدورات المكتملة','الدروس المكتملة','إجمالي الدروس','نسبة الإنجاز','محاولات الاختبارات','الاختبارات المصححة','متوسط الدرجات','آخر نشاط'];
  keys=['user_id','email','display_name','enrolled_courses','completed_courses','lessons_completed','lessons_total','progress_percent','assessment_attempts','graded_assessments','average_score','latest_activity'];
  for(let offset=0;offset<10000;offset+=100){
   const {data,error}=await c.rpc('admin_student_learning_report',{p_query:'',p_limit:100,p_offset:offset});
   if(error) return new Response('تعذر إنشاء التقرير.',{status:500});
   const batch=(data??[]) as Row[]; rows.push(...batch);
   if(batch.length<100) break;
  }
  filename='athari-students.csv';
 }else if(type==='courses'){
  headers=['معرف الدورة','اسم الدورة','الحالة','إجمالي التسجيلات','التسجيلات النشطة','التسجيلات المكتملة','عدد الدروس','سجلات الدروس المكتملة','متوسط التقدم','آخر تسجيل'];
  keys=['course_id','course_title','course_status','enrollment_count','active_enrollments','completed_enrollments','lessons_count','completed_lesson_records','average_progress','last_enrollment'];
  const {data,error}=await c.rpc('admin_course_performance_report');
  if(error) return new Response('تعذر إنشاء التقرير.',{status:500});
  rows=(data??[]) as Row[]; filename='athari-courses.csv';
 }else if(type==='assessments'){
  headers=['معرف الاختبار','اسم الاختبار','النوع','الحالة','عدد المحاولات','تم التسليم','تم التصحيح','ناجحون','متوسط الدرجات','نسبة النجاح','آخر محاولة'];
  keys=['assessment_id','assessment_title','assessment_type','assessment_status','attempt_count','submitted_count','graded_count','passed_count','average_score','pass_rate','latest_attempt'];
  const {data,error}=await c.rpc('admin_assessment_performance_report');
  if(error) return new Response('تعذر إنشاء التقرير.',{status:500});
  rows=(data??[]) as Row[]; filename='athari-assessments.csv';
 }else{
  return new Response('نوع التقرير غير صالح.',{status:400});
 }
 const body=makeCsv(headers,rows,keys);
 return new Response(body,{headers:{
  'content-type':'text/csv; charset=utf-8',
  'content-disposition':`attachment; filename="${filename}"`,
  'cache-control':'no-store',
  'x-content-type-options':'nosniff'
 }});
}
