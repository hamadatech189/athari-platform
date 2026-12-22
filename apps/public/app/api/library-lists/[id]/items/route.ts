import {completedStudentForApi} from '../../../../../lib/student-access';
import {archive} from '../../../../../lib/archive';
const uuid=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const headers={'Cache-Control':'private, no-store'};
async function parse(request:Request){const raw=await request.text();if(raw.length>2048)return null;try{return JSON.parse(raw) as {content_id?:unknown};}catch{return null;}}
export async function POST(request:Request,{params}:{params:Promise<{id:string}>}){
  if(request.headers.get('origin')!==new URL(request.url).origin)return Response.json({error:'طلب غير مسموح'},{status:403,headers});
  const {id}=await params;const body=await parse(request);
  if(!uuid.test(id)||!body||typeof body.content_id!=='string'||!uuid.test(body.content_id))return Response.json({error:'بيانات غير صالحة'},{status:400,headers});
  const access=await completedStudentForApi();if(!access.ok)return access.response;const {client,user}=access;
  const list=await client.from('library_lists').select('id').eq('id',id).eq('user_id',user.id).maybeSingle();
  if(list.error||!list.data)return Response.json({error:'القائمة غير موجودة'},{status:404,headers});
  const visible=await archive().from('content_items').select('id').eq('id',body.content_id).eq('status','Published').is('deleted_at',null).or('published_at.is.null,published_at.lte.now').maybeSingle();
  if(visible.error||!visible.data)return Response.json({error:'المادة غير متاحة'},{status:404,headers});
  const {count,error:countError}=await client.from('library_list_items').select('content_id',{count:'exact',head:true}).eq('list_id',id);
  if(countError)return Response.json({error:'تعذر التحقق من القائمة'},{status:503,headers});
  const existing=await client.from('library_list_items').select('content_id').eq('list_id',id).eq('content_id',body.content_id).maybeSingle();
  if(existing.data)return Response.json({saved:true},{headers});
  if((count??0)>=100)return Response.json({error:'وصلت القائمة إلى الحد الأقصى وهو 100 مادة'},{status:409,headers});
  const last=await client.from('library_list_items').select('position').eq('list_id',id).order('position',{ascending:false}).limit(1).maybeSingle();
  const {error}=await client.from('library_list_items').insert({list_id:id,content_id:body.content_id,position:(last.data?.position??-1)+1});
  if(error)return Response.json({error:'تعذر إضافة المادة إلى القائمة'},{status:400,headers});
  await client.from('library_lists').update({updated_at:new Date().toISOString()}).eq('id',id).eq('user_id',user.id);
  return Response.json({saved:true},{status:201,headers});
}
export async function DELETE(request:Request,{params}:{params:Promise<{id:string}>}){
  if(request.headers.get('origin')!==new URL(request.url).origin)return Response.json({error:'طلب غير مسموح'},{status:403,headers});
  const {id}=await params;const body=await parse(request);
  if(!uuid.test(id)||!body||typeof body.content_id!=='string'||!uuid.test(body.content_id))return Response.json({error:'بيانات غير صالحة'},{status:400,headers});
  const access=await completedStudentForApi();if(!access.ok)return access.response;const {client,user}=access;
  const owned=await client.from('library_lists').select('id').eq('id',id).eq('user_id',user.id).maybeSingle();
  if(owned.error)return Response.json({error:'تعذر التحقق من ملكية القائمة'},{status:503,headers});
  if(!owned.data)return Response.json({error:'القائمة غير موجودة'},{status:404,headers});
  const {error}=await client.from('library_list_items').delete().eq('list_id',id).eq('content_id',body.content_id);
  if(error)return Response.json({error:'تعذر إزالة المادة من القائمة'},{status:403,headers});
  await client.from('library_lists').update({updated_at:new Date().toISOString()}).eq('id',id).eq('user_id',user.id);
  return Response.json({removed:true},{headers});
}
