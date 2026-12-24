'use server';

import {redirect} from 'next/navigation';
import {adminIdentity} from '../../lib/access';
import {staffService} from '../../lib/staff-service';

export async function changeInitialPassword(form:FormData){
 const {c,user}=await adminIdentity();
 const {data:claims,error:claimsError}=await c.auth.getClaims();
 if(claimsError||claims?.claims?.aal!=='aal2')redirect('/mfa');
 const password=String(form.get('password')??'');
 const confirm=String(form.get('confirmation')??'');
 if(password.length<12||password.length>72||password!==confirm)redirect('/change-password?error=invalid');
 const {data:staff,error:staffError}=await c.from('admin_staff_accounts')
  .select('must_change_password').eq('user_id',user.id).maybeSingle();
 if(staffError||!staff?.must_change_password)redirect('/denied');
 const {error}=await c.auth.updateUser({password});
 if(error)redirect('/change-password?error=password');
 const privileged=staffService();
 const {error:clearError}=await privileged.from('admin_staff_accounts')
  .update({must_change_password:false}).eq('user_id',user.id);
 if(clearError){
  // Password update succeeded. Retry only the flag update on next visit;
  // do not report an invalid password or silently grant normal admin access.
  redirect('/change-password?error=save');
 }
 await privileged.from('audit_logs').insert({
  actor_id:user.id,action:'INITIAL_PASSWORD_CHANGED',table_name:'admin_staff_accounts',
  new_data:{user_id:user.id}
 });
 redirect('/dashboard');
}
