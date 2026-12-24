import {supabase} from './supabase';
import {redirect} from 'next/navigation';
import type {User} from '@supabase/supabase-js';

export type AdminIdentity = {
  c: Awaited<ReturnType<typeof supabase>>;
  user: User;
  role: 'OWNER' | 'PUBLISHER';
  roleSlug: string;
  roleName: string;
  permissions: string[];
};

const legacyPublisherPermissions = [
  'dashboard.view','content.view','content.create','content.edit_own','content.publish',
  'content.manage.audio','content.manage.video','content.manage.book','content.manage.transcript',
  'content.manage.clip','content.manage.fatwa','series.manage','media.manage'
];

export async function adminIdentity(): Promise<AdminIdentity> {
  const c=await supabase();
  const {data,error}=await c.auth.getUser();
  if(error||!data.user)redirect('/login');
  const {data:assignment,error:assignmentError}=await c.from('user_roles')
    .select('role,active,role_id').eq('user_id',data.user.id).maybeSingle();
  if(assignmentError||!assignment?.active||!['OWNER','PUBLISHER'].includes(assignment.role))redirect('/denied');

  let roleSlug=assignment.role==='OWNER'?'owner':'publisher';
  let roleName=assignment.role==='OWNER'?'مالك المنصة':'ناشر';
  if(assignment.role_id){
    const {data:roleData,error:roleError}=await c.from('admin_roles').select('slug,name,active').eq('id',assignment.role_id).maybeSingle();
    if(roleError||!roleData||roleData.active===false)redirect('/denied');
    roleSlug=roleData.slug;
    roleName=roleData.name;
  }

  const {data:permissionData,error:permissionError}=await c.rpc('admin_my_permissions');
  let permissions:string[]=[];
  if(!permissionError&&Array.isArray(permissionData)) permissions=permissionData.filter((x):x is string=>typeof x==='string');
  else if(permissionError?.code==='PGRST202'||permissionError?.code==='42883') {
    // Transitional fallback only while the new migration has not been applied.
    // Once the RPC exists, any permission lookup failure is fail-closed.
    permissions=assignment.role==='OWNER'?['*']:legacyPublisherPermissions;
  } else redirect('/denied');

  if(assignment.role==='OWNER')permissions=['*'];
  return {c,user:data.user,role:assignment.role as 'OWNER'|'PUBLISHER',roleSlug,roleName,permissions};
}

export async function requireAdmin(){
  const a=await adminIdentity();
  const {data,error}=await a.c.auth.getClaims();
  if(error||data?.claims?.aal!=='aal2')redirect('/mfa');
  const staff=await a.c.from('admin_staff_accounts').select('must_change_password').eq('user_id',a.user.id).maybeSingle();
  if(staff.error)redirect('/denied');
  if(staff.data?.must_change_password)redirect('/change-password');
  return a;
}

export async function requireOwner(){
  const a=await requireAdmin();
  if(a.role!=='OWNER')redirect('/denied');
  return a;
}

export async function requirePermission(permission:string){
  const a=await requireAdmin();
  if(a.role!=='OWNER'&&!a.permissions.includes(permission))redirect('/denied');
  return a;
}

export function can(a:Pick<AdminIdentity,'role'|'permissions'>,permission:string){
  return a.role==='OWNER'||a.permissions.includes('*')||a.permissions.includes(permission);
}
