import {completedStudentForApi} from '../../../../lib/student-access';
const uuid=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const headers={'Cache-Control':'private, no-store'};
export async function DELETE(request:Request,{params}:{params:Promise<{id:string}>}){
  if(request.headers.get('origin')!==new URL(request.url).origin)return Response.json({error:'طلب غير مسموح'},{status:403,headers});
  const {id}=await params;if(!uuid.test(id))return Response.json({error:'معرف القائمة غير صالح'},{status:400,headers});
  const access=await completedStudentForApi();if(!access.ok)return access.response;const {client,user}=access;
  const {data,error}=await client.from('library_lists').delete().eq('id',id).eq('user_id',user.id).select('id').maybeSingle();
  if(error)return Response.json({error:'تعذر حذف القائمة'},{status:403,headers});
  if(!data)return Response.json({error:'القائمة غير موجودة'},{status:404,headers});
  return Response.json({deleted:true},{headers});
}

export async function PATCH(request:Request,{params}:{params:Promise<{id:string}>}){
 if(request.headers.get('origin')!==new URL(request.url).origin)return Response.json({error:'طلب غير مسموح'},{status:403,headers});
 const {id}=await params;if(!uuid.test(id))return Response.json({error:'معرف القائمة غير صالح'},{status:400,headers});
 const raw=await request.text();if(raw.length>4096)return Response.json({error:'الطلب أكبر من المسموح'},{status:413,headers});
 let body:unknown;try{body=JSON.parse(raw);}catch{return Response.json({error:'بيانات غير صالحة'},{status:400,headers});}
 if(!body||typeof body!=='object')return Response.json({error:'بيانات غير صالحة'},{status:400,headers});
 const value=body as {name?:unknown;description?:unknown};
 const name=typeof value.name==='string'?value.name.trim():'';
 const description=typeof value.description==='string'?value.description.trim():'';
 if(name.length<1||name.length>80||description.length>300)return Response.json({error:'اسم القائمة أو وصفها غير صالح'},{status:400,headers});
 const access=await completedStudentForApi();if(!access.ok)return access.response;
 const {client,user}=access;
 const {data,error}=await client.from('library_lists').update({name,description,updated_at:new Date().toISOString()}).eq('id',id).eq('user_id',user.id).select('id,name,description,updated_at').maybeSingle();
 if(error)return Response.json({error:error.code==='23505'?'لديك قائمة بهذا الاسم بالفعل':'تعذر تحديث القائمة'},{status:error.code==='23505'?409:503,headers});
 if(!data)return Response.json({error:'القائمة غير موجودة'},{status:404,headers});
 return Response.json({list:data},{headers});
}
