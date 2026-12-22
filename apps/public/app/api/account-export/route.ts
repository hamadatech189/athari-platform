import {supabase} from '../../../lib/supabase';

export const dynamic='force-dynamic';
const headers={'Cache-Control':'private, no-store','Content-Type':'application/json; charset=utf-8','X-Content-Type-Options':'nosniff'};
const maxRows=1000;

/** Self-service export of the student's own account data; no admin key or cross-user reads. */
export async function GET(){
 const client=await supabase();
 const {data:{user},error:authError}=await client.auth.getUser();
 if(authError||!user)return Response.json({error:'يلزم تسجيل الدخول'},{status:401,headers});
 const [profile,favorites,reading,media,notifications,preferences,lists,notes,closure]=await Promise.all([
  client.from('profiles').select('display_name,phone,country,region,terms_accepted_at,avatar_path').eq('id',user.id).maybeSingle(),
  client.from('favorites').select('content_id,created_at').eq('user_id',user.id).limit(1000),
  client.from('reading_progress').select('content_id,page_number,updated_at').eq('user_id',user.id).limit(1000),
  client.from('media_progress').select('content_id,position_seconds,duration_seconds,updated_at').eq('user_id',user.id).limit(1000),
  client.from('user_notifications').select('id,title,body,href,created_at,read_at').eq('user_id',user.id).limit(1000),
  client.from('notification_preferences').select('*').eq('user_id',user.id).maybeSingle(),
  client.from('library_lists').select('id,name,description,created_at').eq('user_id',user.id).limit(1000),
  client.from('student_notes').select('content_id,body,created_at,updated_at').eq('user_id',user.id).limit(1000),
  client.from('account_closure_requests').select('status,reason,created_at,reviewed_at').eq('user_id',user.id).limit(1000)
 ]);
 if([profile,favorites,reading,media,notifications,preferences,lists,notes,closure].some(result=>result.error))
  return Response.json({error:'تعذر استخراج جميع بيانات الحساب. لم يُنشأ ملف جزئي.'},{status:503,headers});
 // Refuse a misleading 'complete' export when a collection may be truncated.
 const collections=[favorites,reading,media,notifications,lists,notes,closure];
 if(collections.some(result=>(result.data?.length??0)>=maxRows))
  return Response.json({error:'بيانات حسابك تتجاوز حد التصدير الحالي. اطلب نسخة شاملة من إدارة المنصة بدل تنزيل ملف ناقص.'},{status:409,headers});
 const data={
  exported_at:new Date().toISOString(),
  account:{id:user.id,email:user.email??null,email_confirmed_at:user.email_confirmed_at??null,created_at:user.created_at,last_sign_in_at:user.last_sign_in_at??null},
  profile:profile.data??null,
  favorites:favorites.data??[],reading_progress:reading.data??[],media_progress:media.data??[],
  notifications:notifications.data??[],notification_preferences:preferences.data??null,library_lists:lists.data??[],student_notes:notes.data??[],account_closure_requests:closure.data??[]
 };
 return new Response(JSON.stringify(data,null,2),{status:200,headers:{...headers,'Content-Disposition':'attachment; filename="athari-account-data.json"'}});
}
