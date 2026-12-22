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
  // Permission lookup is mandatory: no legacy publisher fallback on missing RPC.
  if(permissionError||!Array.isArray(permissionData))redirect('/denied');
  const permissions=assignment.role==='OWNER'?['*']:permissionData.filter((x):x is string=>typeof x==='string');
  return {c,user:data.user,role:assignment.role as 'OWNER'|'PUBLISHER',roleSlug,roleName,permissions};
}

export async function requireAdmin(){
  const a=await adminIdentity();
  const {data,error}=await a.c.auth.getClaims();
  if(error||data?.claims?.aal!=='aal2')redirect('/mfa');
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
