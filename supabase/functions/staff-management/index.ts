import {createClient} from 'npm:@supabase/supabase-js@2.120.0';

// Secret-key access remains inside Supabase Edge Functions, never Vercel or client JS.
// Only a verified owner with MFA can create/disable staff accounts.
const json=(body:Record<string,unknown>,status=200)=>Response.json(body,{status,headers:{'cache-control':'no-store','x-content-type-options':'nosniff'}});
const usernamePattern=/^[a-z][a-z0-9._-]{2,31}$/;
const uuidPattern=/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;
const staffEmail=(username:string)=>username+'@staff.imam-alathri.cc';

function verifiedAal(jwt:string,userId:string):boolean {
 try{
  const payload=jwt.split('.')[1];
  if(!payload)return false;
  const decoded=atob(payload.replace(/-/g,'+').replace(/_/g,'/').padEnd(Math.ceil(payload.length/4)*4,'='));
  const claims=JSON.parse(decoded) as Record<string,unknown>;
  // JWT validity was already confirmed by auth.getUser(jwt).
  return claims.sub===userId&&claims.aal==='aal2'&&Number(claims.exp)>Date.now()/1000;
 }catch{return false;}
}

Deno.serve(async req=>{
 if(req.method!=='POST')return json({error:'method'},405);
 const header=req.headers.get('authorization')??'';
 if(!header.startsWith('Bearer '))return json({error:'unauthorized'},401);
 const jwt=header.slice(7);
 const url=Deno.env.get('SUPABASE_URL');
 const anonKey=Deno.env.get('SUPABASE_ANON_KEY');
 const serviceKey=Deno.env.get('SUPABASE_SERVICE_ROLE_KEY');
 if(!url||!anonKey||!serviceKey)return json({error:'configuration'},503);
 const publicClient=createClient(url,anonKey,{auth:{persistSession:false,autoRefreshToken:false}});
 const {data:{user},error:authError}=await publicClient.auth.getUser(jwt);
 if(authError||!user||!verifiedAal(jwt,user.id))return json({error:'mfa_required'},403);
 const admin=createClient(url,serviceKey,{auth:{persistSession:false,autoRefreshToken:false}});
 const {data:assignment,error:assignmentError}=await admin.from('user_roles')
  .select('role,active').eq('user_id',user.id).maybeSingle();
 if(assignmentError||!assignment?.active||!['OWNER','PUBLISHER'].includes(assignment.role))return json({error:'unauthorized'},403);
 const raw=await req.text();
 if(raw.length>3072)return json({error:'payload_too_large'},413);
 let input:Record<string,unknown>;
 try{const v=JSON.parse(raw);if(!v||typeof v!=='object'||Array.isArray(v))throw new Error('invalid');input=v;}
 catch{return json({error:'invalid_fields'},400);}
 if(input.action==='create'){
  if(assignment.role!=='OWNER')return json({error:'not_owner'},403);
  const name=typeof input.name==='string'?input.name.trim():'';
  const username=typeof input.username==='string'?input.username.toLowerCase().trim():'';
  const password=typeof input.password==='string'?input.password:'';
  const roleId=typeof input.role_id==='string'?input.role_id:'';
  if(name.length<2||name.length>120||!usernamePattern.test(username)||password.length<12||password.length>72||!uuidPattern.test(roleId))
   return json({error:'invalid_fields'},400);
  const {data:role,error:roleError}=await admin.from('admin_roles').select('id,slug,active,assignable').eq('id',roleId).maybeSingle();
  if(roleError||!role||role.slug==='owner'||role.active!==true||role.assignable!==true)return json({error:'invalid_role'},400);
  const {data:exists,error:existsError}=await admin.from('admin_staff_accounts').select('user_id').eq('username',username).maybeSingle();
  if(existsError)return json({error:'database'},503);
  if(exists)return json({error:'username_taken'},409);

  const {data:created,error:createError}=await admin.auth.admin.createUser({
   email:staffEmail(username),password,email_confirm:true,app_metadata:{athari_staff_provisioned:true},user_metadata:{display_name:name}
  });
  if(createError||!created.user)return json({error:'username_taken'},409);
  const id=created.user.id;
  try{
   const {error:profileError}=await admin.from('profiles').upsert({id,display_name:name},{onConflict:'id'});
   if(profileError)throw profileError;
   const {error:rolesError}=await admin.from('user_roles').insert({user_id:id,role:'PUBLISHER',role_id:roleId,active:true});
   if(rolesError)throw rolesError;
   const {error:staffError}=await admin.from('admin_staff_accounts').insert({user_id:id,username,must_change_password:true,created_by:user.id});
   if(staffError)throw staffError;
   const {error:auditError}=await admin.from('audit_logs').insert({
    actor_id:user.id,action:'CREATE_STAFF_ACCOUNT',table_name:'admin_staff_accounts',new_data:{user_id:id,username,role_id:roleId}
   });
   if(auditError)throw auditError;
   return json({ok:true});
  }catch{
   // Roll back in FK order; never leave a partially provisioned active login.
   const cleanup=[
    {table:'admin_staff_accounts',column:'user_id'},
    {table:'user_roles',column:'user_id'},
    {table:'profiles',column:'id'}
   ];
   let clean=true;
   for(const item of cleanup){
    const {error}=await admin.from(item.table).delete().eq(item.column,id);
    if(error)clean=false;
   }
   if(clean){
    const {error}=await admin.auth.admin.deleteUser(id);
    if(error)await admin.auth.admin.updateUserById(id,{ban_duration:'876000h'});
   }else{
    await admin.auth.admin.updateUserById(id,{ban_duration:'876000h'});
   }
   return json({error:'database'},503);
  }
 }
 if(input.action==='retire'){
  if(assignment.role!=='OWNER')return json({error:'not_owner'},403);
  const id=typeof input.user_id==='string'?input.user_id:'';
  if(!uuidPattern.test(id)||id===user.id)return json({error:'invalid_target'},403);
  const {data:target,error:targetError}=await admin.from('user_roles')
   .select('role,active').eq('user_id',id).maybeSingle();
  if(targetError||!target||target.role!=='PUBLISHER')return json({error:'invalid_target'},403);
  // Only a separately provisioned staff account loses its login. An ordinary
  // member promoted by the owner keeps access to their learning/profile data.
  // Existing JWTs lose administrative privileges when their role is removed.
  const staffRecord=await admin.from('admin_staff_accounts').select('user_id').eq('user_id',id).maybeSingle();
  if(staffRecord.error)return json({error:'database'},503);
  const provisioned=Boolean(staffRecord.data);
  if(provisioned){
   const {error:banError}=await admin.auth.admin.updateUserById(id,{ban_duration:'876000h'});
   if(banError)return json({error:'database'},503);
  }
  const {error:revokeError}=await admin.from('user_roles').delete().eq('user_id',id);
  if(revokeError)return json({error:'database'},503);
  const {error:staffError}=await admin.from('admin_staff_accounts').delete().eq('user_id',id);
  if(staffError)return json({error:'database'},503);
  await admin.from('audit_logs').insert({
   actor_id:user.id,action:'REMOVE_STAFF_ACCESS',table_name:'user_roles',
   new_data:{user_id:id,access:'revoked',auth_login:provisioned?'banned':'retained'}
  });
  return json({ok:true});
 }
 if(input.action==='rotate'){
  const password=typeof input.password==='string'?input.password:'';
  if(password.length<12||password.length>72)return json({error:'invalid_fields'},400);
  const {data:staff,error:staffError}=await admin.from('admin_staff_accounts')
   .select('must_change_password').eq('user_id',user.id).maybeSingle();
  if(staffError)return json({error:'database'},503);
  if(!staff?.must_change_password)return json({error:'not_required'},409);
  const {error:updateError}=await admin.auth.admin.updateUserById(user.id,{password});
  if(updateError)return json({error:'password_rejected'},400);
  const {error:flagError}=await admin.from('admin_staff_accounts').update({must_change_password:false}).eq('user_id',user.id);
  if(flagError)return json({error:'database'},503);
  await admin.from('audit_logs').insert({
   actor_id:user.id,action:'INITIAL_PASSWORD_CHANGED',table_name:'admin_staff_accounts',new_data:{user_id:user.id}
  });
  return json({ok:true});
 }
 return json({error:'invalid_action'},400);
});
