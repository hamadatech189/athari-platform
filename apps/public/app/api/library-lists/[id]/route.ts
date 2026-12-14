import {supabase} from '../../../../lib/supabase';
const uuid=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const headers={'Cache-Control':'private, no-store'};
export async function DELETE(request:Request,{params}:{params:Promise<{id:string}>}){
  if(request.headers.get('origin')!==new URL(request.url).origin)return Response.json({error:'طلب غير مسموح'},{status:403,headers});
  const {id}=await params;if(!uuid.test(id))return Response.json({error:'معرف القائمة غير صالح'},{status:400,headers});
  const client=await supabase();const {data:{user},error:userError}=await client.auth.getUser();
  if(userError||!user)return Response.json({error:'يلزم تسجيل الدخول'},{status:401,headers});
  const {data,error}=await client.from('library_lists').delete().eq('id',id).eq('user_id',user.id).select('id').maybeSingle();
  if(error)return Response.json({error:'تعذر حذف القائمة'},{status:403,headers});
  if(!data)return Response.json({error:'القائمة غير موجودة'},{status:404,headers});
  return Response.json({deleted:true},{headers});
}
