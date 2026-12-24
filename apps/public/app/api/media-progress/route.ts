import {supabase} from '../../../lib/supabase';
import {archive} from '../../../lib/archive';

const uuid=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const headers={'Cache-Control':'private, no-store'};
function sameOrigin(req:Request){return req.headers.get('origin')===new URL(req.url).origin;}

export async function GET(request:Request){
  const archiveClient=await archive();
  const client=await supabase();
  const {data:{user},error:userError}=await client.auth.getUser();
  if(userError||!user)return Response.json({error:'يلزم تسجيل الدخول'},{status:401,headers});
  const contentId=new URL(request.url).searchParams.get('content_id');
  if(contentId){
    if(!uuid.test(contentId))return Response.json({error:'معرف المادة غير صالح'},{status:400,headers});
    const {data,error}=await client.from('media_progress').select('content_id,position_seconds,duration_seconds,updated_at').eq('user_id',user.id).eq('content_id',contentId).maybeSingle();
    if(error)return Response.json({error:'تعذر تحميل تقدم المشاهدة أو الاستماع'},{status:503,headers});
    return Response.json(data??{content_id:contentId,position_seconds:0,duration_seconds:null,updated_at:null},{headers});
  }
  const {data,error}=await client.from('media_progress').select('content_id,position_seconds,duration_seconds,updated_at').eq('user_id',user.id).order('updated_at',{ascending:false}).limit(40);
  if(error)return Response.json({error:'تعذر تحميل سجل الوسائط'},{status:503,headers});
  const ids=(data??[]).map(x=>x.content_id);
  if(!ids.length)return Response.json({items:[]},{headers});
  const visible=await archiveClient.from('content_items').select('id,kind,title,slug,summary').in('id',ids).in('kind',['audio','video','clip']).eq('status','Published').is('deleted_at',null).or('published_at.is.null,published_at.lte.now');
  if(visible.error)return Response.json({error:'تعذر تحميل بيانات المواد'},{status:503,headers});
  const byId=new Map((visible.data??[]).map(x=>[x.id,x]));
  const items=(data??[]).flatMap(progress=>{const content=byId.get(progress.content_id);return content?[{...progress,content}]:[];});
  return Response.json({items},{headers});
}

export async function POST(request:Request){
  const archiveClient=await archive();
  if(!sameOrigin(request))return Response.json({error:'طلب غير مسموح'},{status:403,headers});
  const raw=await request.text();
  if(raw.length>2048)return Response.json({error:'الطلب أكبر من المسموح'},{status:413,headers});
  let body:unknown;
  try{body=JSON.parse(raw);}catch{return Response.json({error:'بيانات غير صالحة'},{status:400,headers});}
  if(!body||typeof body!=='object')return Response.json({error:'بيانات غير صالحة'},{status:400,headers});
  const value=body as {content_id?:unknown;position_seconds?:unknown;duration_seconds?:unknown};
  const position=value.position_seconds,duration=value.duration_seconds==null?null:value.duration_seconds;
  if(typeof value.content_id!=='string'||!uuid.test(value.content_id)||typeof position!=='number'||!Number.isFinite(position)||position<0||position>86400||
    (duration!==null&&(typeof duration!=='number'||!Number.isFinite(duration)||duration<0||duration>86400))){
    return Response.json({error:'بيانات تقدم الوسائط غير صالحة'},{status:400,headers});
  }
  const client=await supabase();
  const {data:{user},error:userError}=await client.auth.getUser();
  if(userError||!user)return Response.json({error:'يلزم تسجيل الدخول'},{status:401,headers});
  const visible=await archiveClient.from('content_items').select('kind').eq('id',value.content_id).in('kind',['audio','video','clip']).eq('status','Published').is('deleted_at',null).or('published_at.is.null,published_at.lte.now').maybeSingle();
  if(visible.error||!visible.data)return Response.json({error:'المادة غير متاحة'},{status:404,headers});
  const {error}=await client.from('media_progress').upsert({
    user_id:user.id,content_id:value.content_id,position_seconds:position,duration_seconds:duration,updated_at:new Date().toISOString()
  },{onConflict:'user_id,content_id'});
  if(error)return Response.json({error:'تعذر حفظ تقدم الوسائط'},{status:403,headers});
  return Response.json({saved:true},{headers});
}
