import {redirect} from 'next/navigation';
import {supabase} from './supabase';

/** Server-side guard for student-only features; never rely on hidden navigation. */
export async function requireCompletedStudentProfile() {
 const client=await supabase();
 const {data:{user},error}=await client.auth.getUser();
 if(error||!user)redirect('/login');
 const {data:profile,error:profileError}=await client.from('profiles').select('display_name,phone,country,region,terms_accepted_at').eq('id',user.id).maybeSingle();
 if(profileError||!profile||!user.email_confirmed_at||!profile.terms_accepted_at||!profile.display_name?.trim()||!profile.phone?.trim()||!profile.country?.trim()||!profile.region?.trim())redirect('/account?complete=1');
 return {client,user};
}

/** JSON endpoints must return a response, not redirect to an HTML account page. */
export async function completedStudentForApi() {
 const client=await supabase();
 const {data:{user},error}=await client.auth.getUser();
 if(error||!user)return {ok:false as const,response:Response.json({error:'يلزم تسجيل الدخول'},{status:401,headers:{'Cache-Control':'private, no-store'}})};
 const {data:profile,error:profileError}=await client.from('profiles').select('display_name,phone,country,region,terms_accepted_at').eq('id',user.id).maybeSingle();
 if(profileError)return {ok:false as const,response:Response.json({error:'تعذر التحقق من بيانات الحساب'},{status:503,headers:{'Cache-Control':'private, no-store'}})};
 if(!profile||!user.email_confirmed_at||!profile.terms_accepted_at||!profile.display_name?.trim()||!profile.phone?.trim()||!profile.country?.trim()||!profile.region?.trim())
  return {ok:false as const,response:Response.json({error:'يجب استكمال بيانات الحساب وتأكيد البريد الإلكتروني أولًا',complete_profile:true},{status:403,headers:{'Cache-Control':'private, no-store'}})};
 return {ok:true as const,client,user};
}
