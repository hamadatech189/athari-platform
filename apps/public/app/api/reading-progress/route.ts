import {supabase} from '../../../lib/supabase';
import {archive} from '../../../lib/archive';

const uuid=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const headers={'Cache-Control':'private, no-store','X-Content-Type-Options':'nosniff'};
const maxBodyBytes=2048;
function sameOrigin(req:Request){return req.headers.get('origin')===new URL(req.url).origin;}

export async function GET(request:Request){
  await archive();
  const contentId=new URL(request.url).searchParams.get('content_id')??'';
  if(!uuid.test(contentId))return Response.json({error:'معرف الكتاب غير صالح'},{status:400,headers});
  const client=await supabase();
  const {data:{user},error:userError}=await client.auth.getUser();
  if(userError||!user)return Response.json({error:'يلزم تسجيل الدخول'},{status:401,headers});
  const {data,error}=await client.from('reading_progress')
    .select('page_number,updated_at')
    .eq('user_id',user.id)
    .eq('content_id',contentId)
    .maybeSingle();
  if(error)return Response.json({error:'تعذر تحميل تقدم القراءة'},{status:503,headers});
  return Response.json(data??{page_number:null,updated_at:null},{headers});
}

export async function POST(request:Request){
  const archiveClient=await archive();
  if(!sameOrigin(request))return Response.json({error:'طلب غير مسموح'},{status:403,headers});
  const contentLength=Number(request.headers.get('content-length')??0);
  if(contentLength>maxBodyBytes)return Response.json({error:'الطلب أكبر من المسموح'},{status:413,headers});
  const raw=await request.text();
  if(raw.length>maxBodyBytes)return Response.json({error:'الطلب أكبر من المسموح'},{status:413,headers});
  let payload:unknown;
  try{payload=JSON.parse(raw);}catch{return Response.json({error:'بيانات غير صالحة'},{status:400,headers});}
  if(!payload||typeof payload!=='object')return Response.json({error:'بيانات غير صالحة'},{status:400,headers});
  const body=payload as {content_id?:unknown;page_number?:unknown};
  if(typeof body.content_id!=='string'||!uuid.test(body.content_id)||!Number.isSafeInteger(body.page_number)||Number(body.page_number)<1||Number(body.page_number)>100000){
    return Response.json({error:'بيانات تقدم القراءة غير صالحة'},{status:400,headers});
  }
  const client=await supabase();
  const {data:{user},error:userError}=await client.auth.getUser();
  if(userError||!user)return Response.json({error:'يلزم تسجيل الدخول'},{status:401,headers});
  const visible=await archiveClient.from('content_items').select('id')
    .eq('id',body.content_id).eq('kind','book').eq('status','Published').is('deleted_at',null)
    .or('published_at.is.null,published_at.lte.now').maybeSingle();
  if(visible.error||!visible.data)return Response.json({error:'الكتاب غير متاح'},{status:404,headers});
  const {error}=await client.from('reading_progress').upsert({
    user_id:user.id,content_id:body.content_id,page_number:body.page_number,updated_at:new Date().toISOString()
  },{onConflict:'user_id,content_id'});
  if(error)return Response.json({error:'تعذر حفظ تقدم القراءة'},{status:403,headers});
  return Response.json({saved:true},{headers});
}
