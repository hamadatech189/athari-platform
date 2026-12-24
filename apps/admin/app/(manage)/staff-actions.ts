'use server';

import {redirect} from 'next/navigation';
import {z} from 'zod';
import {requireOwner} from '../../lib/access';
import {staffService,staffAuthEmail} from '../../lib/staff-service';

const schema=z.object({
 name:z.string().trim().min(2).max(160),
 username:z.string().trim().toLowerCase().regex(/^[a-z][a-z0-9._-]{2,31}$/),
 password:z.string().min(12).max(72),
 role_id:z.string().uuid()
});

export async function createStaffAccount(form:FormData){
 const owner=await requireOwner(); // Validated session and verified MFA.
 const parsed=schema.safeParse({
  name:form.get('name'),username:form.get('username'),
  password:form.get('password'),role_id:form.get('role_id')
 });
 if(!parsed.success)redirect('/administrators?error=fields');
 const {name,username,password,role_id}=parsed.data;
 const {data:role,error:roleError}=await owner.c.from('admin_roles')
  .select('id,slug,active,assignable').eq('id',role_id).maybeSingle();
 if(roleError||!role||!role.active||!role.assignable||role.slug==='owner'){
  redirect('/administrators?error=role');
 }
 const admin=staffService(); // Service key remains only on the server.
 const {data:existing,error:existingError}=await admin.from('admin_staff_accounts')
  .select('user_id').eq('username',username).maybeSingle();
 if(existingError)redirect('/administrators?error=database');
 if(existing)redirect('/administrators?error=username');
 const {data:created,error:createError}=await admin.auth.admin.createUser({
  email:staffAuthEmail(username),password,email_confirm:true,
  user_metadata:{display_name:name}
 });
 if(createError||!created.user)redirect('/administrators?error=provision');
 const uid=created.user.id;
 try{
  const profile=await admin.from('profiles').upsert({id:uid,display_name:name},{onConflict:'id'});
  if(profile.error)throw profile.error;
  const assignment=await admin.from('user_roles').insert({user_id:uid,role:'PUBLISHER',role_id,active:true});
  if(assignment.error)throw assignment.error;
  const staff=await admin.from('admin_staff_accounts').insert({
   user_id:uid,username,must_change_password:true,created_by:owner.user.id
  });
  if(staff.error)throw staff.error;
  const audit=await admin.from('audit_logs').insert({
   actor_id:owner.user.id,action:'CREATE_STAFF_ACCOUNT',table_name:'admin_staff_accounts',
   new_data:{user_id:uid,username,role_id}
  });
  if(audit.error)throw audit.error;
 }catch(e){
  // Roll back dependent rows before deleting the auth identity. Some deployments
  // use restrictive foreign keys instead of ON DELETE CASCADE.
  const cleanup=[
   {table:'admin_staff_accounts',column:'user_id'},
   {table:'user_roles',column:'user_id'},
   {table:'profiles',column:'id'}
  ] as const;
  let cleanupFailed=false;
  for(const item of cleanup){
   const {error}=await admin.from(item.table).delete().eq(item.column,uid);
   if(error){
    cleanupFailed=true;
    console.error('STAFF_CLEANUP_FAILED',item.table,uid,error.message);
   }
  }
  // If cleanup failed, preserve the identity for investigation rather than
  // accidentally orphaning records with unknown foreign-key semantics.
  if(!cleanupFailed){
   const {error:rollbackError}=await admin.auth.admin.deleteUser(uid);
   if(rollbackError)console.error('STAFF_ROLLBACK_FAILED',uid,rollbackError.message);
  }else{
   // Never leave an active account after a failed rollback.
   const {error:banError}=await admin.auth.admin.updateUserById(uid,{ban_duration:'876000h'});
   if(banError)console.error('STAFF_DISABLE_FAILED',uid,banError.message);
  }
  console.error('STAFF_PROVISION_FAILED',e instanceof Error?e.message:'Database failure');
  redirect('/administrators?error=database');
 }
 redirect('/administrators?created=1');
}
