'use server';
import {redirect} from 'next/navigation';
import {z} from 'zod';
import {requirePermission} from '../../lib/access';

const text=(f:FormData,k:string)=>String(f.get(k)??'').trim();
const fail=(route:string)=>redirect(`${route}?error=1`);
const ok=(route:string)=>redirect(`${route}?saved=1`);

export async function saveCourse(f:FormData){
 const {c,user}=await requirePermission('courses.manage');
 const id=text(f,'id');const schema=z.object({title:z.string().min(2).max(250),slug:z.string().min(2).max(250).regex(/^[a-z0-9-]+$/),description:z.string().max(12000),status:z.enum(['Draft','Published','Archived']),access_level:z.enum(['account','enrolled'])});
 const v=schema.safeParse({title:text(f,'title'),slug:text(f,'slug'),description:text(f,'description'),status:text(f,'status')||'Draft',access_level:text(f,'access_level')||'account'});
 if(!v.success)fail('/courses');
 const payload={...v.data,created_by:user.id,updated_at:new Date().toISOString()};
 const r=id?await c.from('courses').update(payload).eq('id',id):await c.from('courses').insert(payload);
 if(r.error)fail('/courses');ok('/courses');
}
export async function saveCourseSection(f:FormData){
 const {c}=await requirePermission('courses.manage');
 const r=await c.from('course_sections').insert({course_id:text(f,'course_id'),title:text(f,'title'),description:text(f,'description'),display_order:Number(f.get('display_order')||0)});
 if(r.error)fail('/courses');ok('/courses');
}
export async function saveCourseLesson(f:FormData){
 const {c}=await requirePermission('courses.manage');
 const asset=text(f,'asset_id')||null,video=text(f,'external_video_url')||null,content=text(f,'content_id')||null;
 const r=await c.from('course_lessons').insert({section_id:text(f,'section_id'),title:text(f,'title'),description:text(f,'description'),asset_id:asset,external_video_url:video,content_id:content,duration_seconds:f.get('duration_seconds')?Number(f.get('duration_seconds')):null,is_preview:f.get('is_preview')==='on',display_order:Number(f.get('display_order')||0)});
 if(r.error)fail('/courses');ok('/courses');
}
export async function saveAssessment(f:FormData){
 const {c,user}=await requirePermission('assessments.manage');
 const id=text(f,'id');const payload={title:text(f,'title'),description:text(f,'description'),assessment_type:text(f,'assessment_type')||'exam',status:text(f,'status')||'Draft',duration_minutes:f.get('duration_minutes')?Number(f.get('duration_minutes')):null,pass_mark:Number(f.get('pass_mark')||50),max_attempts:f.get('max_attempts')?Number(f.get('max_attempts')):null,shuffle_questions:f.get('shuffle_questions')==='on',show_answers_after_submit:f.get('show_answers_after_submit')==='on',created_by:user.id,updated_at:new Date().toISOString()};
 if(!payload.title||payload.title.length>250||!['exam','quiz','practice'].includes(payload.assessment_type)||!['Draft','Published','Archived'].includes(payload.status)||payload.pass_mark<0||payload.pass_mark>100)fail('/assessments');
 const r=id?await c.from('assessments').update(payload).eq('id',id):await c.from('assessments').insert(payload);
 if(r.error)fail('/assessments');ok('/assessments');
}
export async function saveQuestion(f:FormData){
 const {c}=await requirePermission('assessments.manage');
 const r=await c.from('assessment_questions').insert({assessment_id:text(f,'assessment_id'),question_text:text(f,'question_text'),question_type:text(f,'question_type'),points:Number(f.get('points')||1),display_order:Number(f.get('display_order')||0)});
 if(r.error)fail('/assessments');ok('/assessments');
}
export async function saveQuestionOption(f:FormData){
 const {c}=await requirePermission('assessments.manage');
 const r=await c.from('assessment_options').insert({question_id:text(f,'question_id'),option_text:text(f,'option_text'),is_correct:f.get('is_correct')==='on',display_order:Number(f.get('display_order')||0)});
 if(r.error)fail('/assessments');ok('/assessments');
}
export async function reviewFatwa(f:FormData){
 const {c,user}=await requirePermission('fatwa_inbox.manage');
 const id=text(f,'id'),status=text(f,'status'),answer=text(f,'answer'),source=text(f,'source'),reference=text(f,'reference');
 if(!['pending','in_review','answered','published','rejected'].includes(status))fail('/fatwa-inbox');
 if(status==='published'){
  if(answer.length<10||source.length<2)fail('/fatwa-inbox');
  const {error}=await c.from('fatwa_submissions').update({answer,answered_by:user.id,answered_at:new Date().toISOString(),updated_at:new Date().toISOString()}).eq('id',id);
  if(error)fail('/fatwa-inbox');
  const {error:publishError}=await c.rpc('publish_fatwa_submission',{p_submission:id,p_source:source,p_reference:reference||null});
  if(publishError)fail('/fatwa-inbox');
  ok('/fatwa-inbox');
 }
 const payload:Record<string,unknown>={status,updated_at:new Date().toISOString()};
 if(answer){payload.answer=answer;payload.answered_by=user.id;payload.answered_at=new Date().toISOString();}
 const r=await c.from('fatwa_submissions').update(payload).eq('id',id);
 if(r.error)fail('/fatwa-inbox');ok('/fatwa-inbox');
}

export async function saveAnnouncement(f:FormData){
 const {c,user}=await requirePermission('announcements.manage');
 const id=text(f,'id'),title=text(f,'title'),body=text(f,'body');
 const target=text(f,'target_url')||'/';
 const isActive=f.get('is_active')==='on',sendPush=f.get('send_push')==='on';
 const toTimestamp=(key:string,endOfDay=false)=>{
  const value=text(f,key);
  if(!value)return null;
  if(!/^\d{4}-\d{2}-\d{2}$/.test(value))return undefined;
  const parsed=new Date(`${value}T${endOfDay?'23:59:59.999':'00:00:00.000'}Z`);
  return Number.isNaN(parsed.getTime())||parsed.toISOString().slice(0,10)!==value?undefined:parsed.toISOString();
 };
 const startsAt=toTimestamp('starts_at'),endsAt=toTimestamp('ends_at',true);
 const validTarget=(target.startsWith('/')&&!target.startsWith('//'))||/^https:\/\/[^\s]+$/i.test(target);
 if(title.length<1||title.length>180||body.length>500||!validTarget||
    startsAt===undefined||endsAt===undefined||
    (startsAt&&endsAt&&new Date(endsAt)<=new Date(startsAt))||
    (sendPush&&(!isActive||(startsAt&&new Date(startsAt)>new Date())||(endsAt&&new Date(endsAt)<=new Date()))))fail('/announcements');
 const color=/^#[0-9a-f]{6}$/i;
 const background=text(f,'background_color')||'#10283d';
 const textColor=text(f,'text_color')||'#fffaf0';
 const order=Number(f.get('display_order')??0);
 if(!color.test(background)||!color.test(textColor)||!Number.isInteger(order)||Math.abs(order)>10000)fail('/announcements');
 const payload={title,body,target_url:target,background_color:background,text_color:textColor,is_active:isActive,display_order:order,starts_at:startsAt,ends_at:endsAt,created_by:user.id,updated_at:new Date().toISOString()};
 const r=id?await c.from('announcements').update(payload).eq('id',id):await c.from('announcements').insert(payload);
 if(r.error)fail('/announcements');
 if(sendPush){
  const href=target.startsWith('/')?target:'/announcements';
  const {data,error}=await c.functions.invoke('send-web-push',{body:{title,body,href}});
  if(error||!data)redirect('/announcements?saved=1&push_error=1');
  redirect(`/announcements?saved=1&push_sent=${Number(data.sent??0)}&push_expired=${Number(data.expired??0)}&push_failed=${Number(data.failed??0)}`);
 }
 ok('/announcements');
}

export async function saveLiveEvent(f:FormData){
 const {c,user}=await requirePermission('live.manage');
 const id=text(f,'id');const payload={title:text(f,'title'),description:text(f,'description'),provider:'youtube',video_id:text(f,'video_id')||null,scheduled_at:text(f,'scheduled_at')||null,status:text(f,'status')||'scheduled',notify_subscribers:f.get('notify_subscribers')==='on',created_by:user.id,updated_at:new Date().toISOString()};
 if(!payload.title||!['scheduled','live','ended','cancelled'].includes(payload.status))fail('/live-events');
 const r=id?await c.from('live_events').update(payload).eq('id',id):await c.from('live_events').insert(payload);
 if(r.error)fail('/live-events');ok('/live-events');
}

export async function gradeShortAnswer(f:FormData){
 const {c}=await requirePermission('assessments.manage');
 const answer=text(f,'answer_id');const points=Number(f.get('awarded_points'));const feedback=text(f,'grader_feedback');
 if(!answer||!Number.isFinite(points)||points<0)fail('/grading');
 const {error}=await c.rpc('grade_short_answer',{p_answer:answer,p_points:points,p_feedback:feedback});
 if(error)fail('/grading');ok('/grading');
}

export async function sendPushBroadcast(f:FormData){
 const {c}=await requirePermission('notifications.manage');
 const title=text(f,'title'),body=text(f,'body'),href=text(f,'href')||'/notifications';
 if(title.length<1||title.length>120||body.length>500||!href.startsWith('/')||href.startsWith('//'))fail('/push-broadcast');
 const {data,error}=await c.functions.invoke('send-web-push',{body:{title,body,href}});
 if(error||!data)fail('/push-broadcast');
 redirect(`/push-broadcast?sent=${Number(data.sent??0)}&expired=${Number(data.expired??0)}&failed=${Number(data.failed??0)}`);
}
