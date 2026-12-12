import {supabase} from './supabase';
import {redirect} from 'next/navigation';
export async function adminIdentity(){const c=await supabase();const {data,error}=await c.auth.getUser();if(error||!data.user)redirect('/login');const {data:role,error:roleError}=await c.from('user_roles').select('role,active').eq('user_id',data.user.id).maybeSingle();if(roleError||!role?.active||!['OWNER','PUBLISHER'].includes(role.role))redirect('/denied');return {c,user:data.user,role:role.role as 'OWNER'|'PUBLISHER'};}
export async function requireAdmin(){const a=await adminIdentity();const {data,error}=await a.c.auth.getClaims();if(error||data?.claims?.aal!=='aal2')redirect('/mfa');return a;}
export async function requireOwner(){const a=await requireAdmin();if(a.role!=='OWNER')redirect('/denied');return a;}
