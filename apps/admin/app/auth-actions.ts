"use server";
import {redirect} from 'next/navigation';
import {z} from 'zod';
import {supabase} from '../lib/supabase';
import {adminIdentity} from '../lib/access';
import {staffAuthEmail} from '../lib/staff-service';
export async function login(form:FormData){
 const identifier=String(form.get('email')??'').trim().toLowerCase();
 const password=String(form.get('password')??'');
 const username=/^[a-z][a-z0-9._-]{2,31}$/.test(identifier);
 const validEmail=z.string().email().max(254).safeParse(identifier).success;
 if((!username&&!validEmail)||password.length<1||password.length>128)redirect('/login?error=1');
 const email=username?staffAuthEmail(identifier):identifier;
 const c=await supabase();
 const {error}=await c.auth.signInWithPassword({email,password});
 if(error)redirect('/login?error=1');
 redirect('/secure-panel');
}
export async function logout(){const c=await supabase();await c.auth.signOut({scope:'local'});redirect('/login');}
export type Enrollment={id:string;secret:string;qrCode:string;error:string};
export async function enroll(_:Enrollment,form:FormData):Promise<Enrollment>{void form;const {c}=await adminIdentity();const {data:existing,error:listError}=await c.auth.mfa.listFactors();if(listError||existing.totp.length)return {id:'',secret:'',qrCode:'',error:'يوجد عامل تحقق مسجل أو تعذر التحقق.'};for(const f of existing.all){if(f.factor_type==='totp'&&f.status==='unverified'){const {error}=await c.auth.mfa.unenroll({factorId:f.id});if(error)return {id:'',secret:'',qrCode:'',error:'تعذر إعادة إعداد العامل.'};}}const {data,error}=await c.auth.mfa.enroll({factorType:'totp',friendlyName:'Athari Admin'});if(error||!data)return {id:'',secret:'',qrCode:'',error:'تعذر إعداد التحقق الثنائي.'};const qr=data.totp.qr_code;const qrCode=typeof qr==='string'&&qr.length<=200000&&/^data:image\/(?:svg\+xml|png)(?:;[^,]*)?,/i.test(qr)?qr:'';return {id:data.id,secret:data.totp.secret,qrCode,error:''};}
export async function verify(form:FormData){const {c}=await adminIdentity();const v=z.object({factorId:z.string().uuid(),code:z.string().regex(/^\d{6}$/)}).safeParse(Object.fromEntries(form));if(!v.success)redirect('/mfa?error=1');const {error}=await c.auth.mfa.challengeAndVerify(v.data);if(error)redirect('/mfa?error=1');redirect('/secure-panel');}
