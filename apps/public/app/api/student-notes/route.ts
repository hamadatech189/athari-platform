import {completedStudentForApi} from '../../../lib/student-access';
import {archive} from '../../../lib/archive';
const headers={'Cache-Control':'private, no-store','X-Content-Type-Options':'nosniff'};
const uuid=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
function originAllowed(request:Request){return request.headers.get('origin')===new URL(request.url).origin;}
export async function GET(request:Request){
 const access=await completedStudentForApi();if(!access.ok)return access.response;
 const {client,user}=access;
 const id=new URL(request.url).searchParams.get('content_id');
 if(id&&!uuid.test(id))return Response.json({error:'معرف غير صالح'},{status:400,headers});
 let query=client.from('student_notes').select('id,content_id,body,created_at,updated_at').eq('user_id',user.id).order('updated_at',{ascending:false}).limit(100);
 if(id)query=query.eq('content_id',id);
 const {data,error}=await query;
 if(error)return Response.json({error:'تعذر تحميل الملاحظات'},{status:503,headers});
 return Response.json({notes:data??[]},{headers});
}
export async function POST(request:Request){
 if(!originAllowed(request))return Response.json({error:'طلب غير مسموح'},{status:403,headers});
 if(Number(request.headers.get('content-length')??0)>8192)return Response.json({error:'الطلب كبير جدًا'},{status:413,headers});
 const raw=await request.text();if(raw.length>8192)return Response.json({error:'الطلب كبير جدًا'},{status:413,headers});
 let payload:unknown;try{payload=JSON.parse(raw);}catch{return Response.json({error:'بيانات غير صالحة'},{status:400,headers});}
 if(!payload||typeof payload!=='object')return Response.json({error:'بيانات غير صالحة'},{status:400,headers});
 const {content_id,body}=payload as {content_id?:unknown;body?:unknown};
 if(typeof content_id!=='string'||!uuid.test(content_id)||typeof body!=='string'||!body.trim()||body.trim().length>4000)return Response.json({error:'الملاحظة غير صالحة'},{status:400,headers});
 const access=await completedStudentForApi();if(!access.ok)return access.response;
 const {client,user}=access;
 const visible=await archive().from('content_items').select('id,kind').eq('id',content_id).eq('status','Published').is('deleted_at',null).or('published_at.is.null,published_at.lte.now').maybeSingle();
 if(visible.error||!visible.data)return Response.json({error:'المادة غير متاحة'},{status:404,headers});
 const detail=await archive().rpc('archive_detail_lookup',{p_kind:visible.data.kind,p_key:'~'+content_id}).maybeSingle();
 if(detail.error||!detail.data)return Response.json({error:'المادة غير متاحة للنشر'},{status:404,headers});
 const {data,error}=await client.from('student_notes').upsert({user_id:user.id,content_id,body:body.trim(),updated_at:new Date().toISOString()},{onConflict:'user_id,content_id'}).select('id,content_id,body,updated_at').single();
 if(error)return Response.json({error:'تعذر حفظ الملاحظة'},{status:503,headers});
 return Response.json({note:data},{headers});
}
export async function DELETE(request:Request){
 if(!originAllowed(request))return Response.json({error:'طلب غير مسموح'},{status:403,headers});
 const contentId=new URL(request.url).searchParams.get('content_id');
 if(!contentId||!uuid.test(contentId))return Response.json({error:'معرف غير صالح'},{status:400,headers});
 const access=await completedStudentForApi();if(!access.ok)return access.response;
 const {error}=await access.client.from('student_notes').delete().eq('user_id',access.user.id).eq('content_id',contentId);
 if(error)return Response.json({error:'تعذر حذف الملاحظة'},{status:503,headers});
 return Response.json({deleted:true},{headers});
}
