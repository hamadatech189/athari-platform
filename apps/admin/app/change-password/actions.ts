'use server';
import {redirect} from 'next/navigation';
import {adminIdentity} from '../../lib/access';

export async function changeInitialPassword(form:FormData){
 const {c,user}=await adminIdentity();
 const {data:claims,error:claimsError}=await c.auth.getClaims();
 if(claimsError||claims?.claims?.aal!=='aal2')redirect('/mfa');
 const password=String(form.get('password')??'');
 const confirm=String(form.get('confirmation')??'');
 if(password.length<12||password.length>72||password!==confirm)
  redirect('/change-password?error=invalid');
 const {data:staff,error:staffError}=await c.from('admin_staff_accounts')
  .select('must_change_password').eq('user_id',user.id).maybeSingle();
 if(staffError||!staff?.must_change_password)redirect('/denied');
 const {data,error}=await c.functions.invoke('staff-management',{
  body:{action:'rotate',password}
 });
 if(error||data?.ok!==true)redirect('/change-password?error=save');
 redirect('/secure-panel');
}
