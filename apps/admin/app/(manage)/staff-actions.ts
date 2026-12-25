'use server';
import {redirect} from 'next/navigation';
import {z} from 'zod';
import {requireOwner} from '../../lib/access';

const schema=z.object({
 name:z.string().trim().min(2).max(120),
 username:z.string().trim().toLowerCase().regex(/^[a-z][a-z0-9._-]{2,31}$/),
 password:z.string().min(12).max(72),
 role_id:z.string().uuid()
});

// The signed-in owner's JWT and verified MFA are forwarded to the
// Supabase Edge Function. Privileged Auth credentials never live on Vercel.
export async function createStaffAccount(form:FormData){
 const owner=await requireOwner();
 const parsed=schema.safeParse({
  name:form.get('name'),username:form.get('username'),
  password:form.get('password'),role_id:form.get('role_id')
 });
 if(!parsed.success)redirect('/administrators?error=fields');
 const {data,error}=await owner.c.functions.invoke('staff-management',{
  body:{action:'create',...parsed.data}
 });
 if(error||data?.ok!==true)redirect('/administrators?error=provision');
 redirect('/administrators?created=1');
}
