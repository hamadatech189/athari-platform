import {supabase} from '../../../lib/supabase';
import {archive} from '../../../lib/archive';
const headers={'Cache-Control':'private, no-store'};
function sameOrigin(req:Request){return req.headers.get('origin')===new URL(req.url).origin;}

export async function GET(){
  const archiveClient=await archive();
  const client=await supabase();
  const {data:{user},error:userError}=await client.auth.getUser();
  if(userError||!user)return Response.json({error:'يلزم تسجيل الدخول'},{status:401,headers});
  const {data:lists,error}=await client.from('library_lists').select('id,name,description,created_at,updated_at').eq('user_id',user.id).order('updated_at',{ascending:false}).limit(50);
  if(error)return Response.json({error:'تعذر تحميل قوائمك'},{status:503,headers});
  const ids=(lists??[]).map(x=>x.id);
  if(!ids.length)return Response.json({lists:[]},{headers});
  const pages=await Promise.all([0,1,2,3,4].map(page=>client.from('library_list_items').select('list_id,content_id,position').in('list_id',ids).order('position',{ascending:true}).range(page*1000,page*1000+999)));
  const itemError=pages.find(page=>page.error)?.error;
  if(itemError)return Response.json({error:'تعذر تحميل محتويات القوائم'},{status:503,headers});
  const items=pages.flatMap(page=>page.data??[]);
  const contentIds=[...new Set(items.map(x=>x.content_id))];
  const content=contentIds.length?await archiveClient.from('content_items').select('id,kind,title,slug,summary').in('id',contentIds).eq('status','Published').is('deleted_at',null).or('published_at.is.null,published_at.lte.now'):null;
  if(content?.error)return Response.json({error:'تعذر تحميل بيانات المواد'},{status:503,headers});
  const byId=new Map((content?.data??[]).map(x=>[x.id,x]));
  return Response.json({lists:(lists??[]).map(list=>({...list,items:items.filter(x=>x.list_id===list.id).flatMap(item=>{const entry=byId.get(item.content_id);return entry?[{...entry,position:item.position}]:[];})}))},{headers});
}

export async function POST(request:Request){
  if(!sameOrigin(request))return Response.json({error:'طلب غير مسموح'},{status:403,headers});
  const raw=await request.text();
  if(raw.length>4096)return Response.json({error:'الطلب أكبر من المسموح'},{status:413,headers});
  let body:unknown;try{body=JSON.parse(raw);}catch{return Response.json({error:'بيانات غير صالحة'},{status:400,headers});}
  if(!body||typeof body!=='object')return Response.json({error:'بيانات غير صالحة'},{status:400,headers});
  const value=body as {name?:unknown;description?:unknown};
  const name=typeof value.name==='string'?value.name.trim():'';
  const description=typeof value.description==='string'?value.description.trim():'';
  if(name.length<1||name.length>80||description.length>300)return Response.json({error:'اسم القائمة أو وصفها غير صالح'},{status:400,headers});
  const client=await supabase();
  const {data:{user},error:userError}=await client.auth.getUser();
  if(userError||!user)return Response.json({error:'يلزم تسجيل الدخول'},{status:401,headers});
  const {count,error:countError}=await client.from('library_lists').select('id',{count:'exact',head:true}).eq('user_id',user.id);
  if(countError)return Response.json({error:'تعذر التحقق من عدد القوائم'},{status:503,headers});
  if((count??0)>=50)return Response.json({error:'وصلت إلى الحد الأقصى وهو 50 قائمة'},{status:409,headers});
  const {data,error}=await client.from('library_lists').insert({user_id:user.id,name,description}).select('id,name,description,created_at,updated_at').single();
  if(error)return Response.json({error:error.code==='23505'?'لديك قائمة بهذا الاسم بالفعل':'تعذر إنشاء القائمة'},{status:error.code==='23505'?409:400,headers});
  return Response.json({list:{...data,items:[]}},{status:201,headers});
}
