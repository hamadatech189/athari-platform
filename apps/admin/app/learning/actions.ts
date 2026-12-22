'use server';
import {redirect} from 'next/navigation';
import {requireOwner} from '../../lib/access';
const uuid=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
export async function createCourse(form:FormData){
 const {c}=await requireOwner();
 const title=String(form.get('title')??'').trim(),slug=String(form.get('slug')??'').trim().toLowerCase(),description=String(form.get('description')??'').trim();
 if(title.length<3||title.length>200||!/^[a-z0-9-]{2,150}$/.test(slug)||description.length>10000)redirect('/learning?error=validation');
 const {error}=await c.from('learning_courses').insert({title,slug,description,status:'Draft'});
 redirect(error?'/learning?error=save':'/learning?saved=course');
}
export async function createLesson(form:FormData){
 const {c}=await requireOwner();
 const course_id=String(form.get('course_id')??''),content_id=String(form.get('content_id')??''),title=String(form.get('title')??'').trim(),position=Number(form.get('position'));
 if(!uuid.test(course_id)||!uuid.test(content_id)||title.length<1||title.length>200||!Number.isInteger(position)||position<1||position>10000)redirect('/learning?error=validation');
 const content=await c.from('content_items').select('id').eq('id',content_id).eq('status','Published').is('deleted_at',null).or('published_at.is.null,published_at.lte.now').maybeSingle();
 if(content.error||!content.data)redirect('/learning?error=unavailable');
 const {error}=await c.from('learning_lessons').insert({course_id,content_id,title,position});
 redirect(error?'/learning?error=save':'/learning?saved=lesson');
}
export async function createExam(form:FormData){
 const {c}=await requireOwner();
 const course_id=String(form.get('course_id')??''),title=String(form.get('title')??'').trim(),passing_percent=Number(form.get('passing_percent')),max_attempts=Number(form.get('max_attempts'));
 if(!uuid.test(course_id)||title.length<2||title.length>200||!Number.isInteger(passing_percent)||passing_percent<1||passing_percent>100||!Number.isInteger(max_attempts)||max_attempts<1||max_attempts>20)redirect('/learning?error=validation');
 const {error}=await c.from('learning_exams').insert({course_id,title,passing_percent,max_attempts,status:'Draft'});
 redirect(error?'/learning?error=save':'/learning?saved=exam');
}
export async function createQuestion(form:FormData){
 const {c}=await requireOwner();
 const exam_id=String(form.get('exam_id')??''),prompt=String(form.get('prompt')??'').trim(),position=Number(form.get('position')),correct_index=Number(form.get('correct_index'));
 const options=String(form.get('options')??'').split(/\r?\n/).map(x=>x.trim()).filter(Boolean);
 if(!uuid.test(exam_id)||prompt.length<3||prompt.length>2000||!Number.isInteger(position)||position<1||position>500||options.length<2||options.length>8||options.some(x=>x.length>500)||!Number.isInteger(correct_index)||correct_index<0||correct_index>=options.length)redirect('/learning?error=validation');
 const exam=await c.from('learning_exams').select('status').eq('id',exam_id).maybeSingle();
 if(exam.error||!exam.data||exam.data.status!=='Draft')redirect('/learning?error=locked');
 const attempts=await c.from('learning_attempts').select('id',{count:'exact',head:true}).eq('exam_id',exam_id);
 if(attempts.error||attempts.count)redirect('/learning?error=locked');
 const {error}=await c.from('learning_questions').insert({exam_id,prompt,position,options,correct_index});
 redirect(error?'/learning?error=save':'/learning?saved=question');
}
export async function publishLearning(form:FormData){
 const {c}=await requireOwner();
 const kind=String(form.get('kind')??''),id=String(form.get('id')??''),status=String(form.get('status')??'');
 if(!uuid.test(id)||!['course','exam'].includes(kind)||!['Draft','Published','Archived'].includes(status))redirect('/learning?error=validation');
 const table=kind==='course'?'learning_courses':'learning_exams';
 if(kind==='exam'&&status==='Draft'){
  const attempts=await c.from('learning_attempts').select('id',{count:'exact',head:true}).eq('exam_id',id);
  if(attempts.error||attempts.count)redirect('/learning?error=locked');
 }
 if(kind==='exam'&&status==='Published'){
  const exam=await c.from('learning_exams').select('course_id').eq('id',id).maybeSingle();
  if(exam.error||!exam.data)redirect('/learning?error=unavailable');
  const course=await c.from('learning_courses').select('status').eq('id',exam.data.course_id).maybeSingle();
  if(course.error||course.data?.status!=='Published')redirect('/learning?error=course');
  const {count,error}=await c.from('learning_questions').select('id',{head:true,count:'exact'}).eq('exam_id',id);
  if(error||!count)redirect('/learning?error=empty');
 }
 const payload=kind==='course'?{status,published_at:status==='Published'?new Date().toISOString():null}:{status};
 const {data:updated,error}=await c.from(table).update(payload).eq('id',id).select('id').maybeSingle();
 redirect(error||!updated?'/learning?error=save':'/learning?saved=status');
}
