'use server';
import {redirect} from 'next/navigation';
import {requirePermission} from '../../lib/access';

const text=(f:FormData,k:string)=>String(f.get(k)??'').trim();
const fail=(route:string)=>redirect(`${route}?error=1`);
const ok=(route:string)=>redirect(`${route}?saved=1`);

export async function reviewFatwa(f:FormData){
 const {c,user}=await requirePermission('fatwa_inbox.manage');
 const id=text(f,'id'),status=text(f,'status'),answer=text(f,'answer'),source=text(f,'source'),reference=text(f,'reference');
 if(!['pending','in_review','needs_info','answered','published','rejected','closed'].includes(status))fail('/fatwa-inbox');
 if((['answered','published','needs_info'].includes(status))&&answer.length<10)fail('/fatwa-inbox');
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

export async function sendPushBroadcast(f:FormData){
 const {c}=await requirePermission('notifications.manage');
 const title=text(f,'title'),body=text(f,'body'),href=text(f,'href')||'/notifications';
 if(title.length<1||title.length>120||body.length>500||!href.startsWith('/')||href.startsWith('//'))fail('/push-broadcast');
 const {data,error}=await c.functions.invoke('send-web-push',{body:{title,body,href}});
 if(error||!data)fail('/push-broadcast');
 redirect(`/push-broadcast?sent=${Number(data.sent??0)}&expired=${Number(data.expired??0)}&failed=${Number(data.failed??0)}`);
}
