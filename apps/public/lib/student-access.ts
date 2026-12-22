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
