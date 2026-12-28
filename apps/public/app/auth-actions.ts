"use server";
import {redirect} from 'next/navigation';
import {z} from 'zod';
import {supabase} from '../lib/supabase';
import {siteUrl} from '../lib/site-url';
import {safeReturnPath} from '../lib/return-path.mjs';
import {archive} from '../lib/archive';
import {profileSchema,isSupportedCountry} from '../lib/member-profile';
const emailSchema=z.string().email().max(254);
const credentials=z.object({email:emailSchema,password:z.string().min(1).max(128)});
const fresh=z.string().min(12).max(128);
function callback(path:string){return siteUrl(path).toString();}
export async function login(form:FormData){const next=safeReturnPath(form.get('next'));const errorPath='/login?error=1&next='+encodeURIComponent(next);const v=credentials.safeParse(Object.fromEntries(form));if(!v.success)redirect(errorPath);const c=await supabase();const {error}=await c.auth.signInWithPassword(v.data);if(error)redirect(errorPath);redirect(next);}
export async function register(form:FormData){
 const v=credentials.extend({password:fresh,confirm_password:fresh}).merge(profileSchema).safeParse(Object.fromEntries(form));
 if(!v.success||v.data.password!==v.data.confirm_password||!isSupportedCountry(v.data.country_code,v.data.country_name))redirect('/register?error=1');
 const settingsClient=await archive();const {data:registration,error:registrationError}=await settingsClient.from('site_settings').select('value').eq('key','registration_settings').eq('is_public',true).maybeSingle();
 if(registrationError||((registration?.value as {enabled?:boolean}|null)?.enabled===false))redirect('/register?closed=1');
 const c=await supabase();const d=v.data;const display_name=[d.first_name,d.middle_name,d.last_name].join(' ').slice(0,120);
 const {error}=await c.auth.signUp({email:d.email,password:d.password,options:{data:{display_name,first_name:d.first_name,middle_name:d.middle_name,last_name:d.last_name,phone:d.phone,country_code:d.country_code,country_name:d.country_name,administrative_area:d.administrative_area,locality:d.locality,birth_date:d.birth_date,gender:d.gender},emailRedirectTo:callback('/auth/callback')}});
 if(error)redirect('/register?error=1');redirect('/login?sent=1');
}
export async function saveProfile(form:FormData){
 const v=profileSchema.safeParse(Object.fromEntries(form));if(!v.success||!isSupportedCountry(v.data.country_code,v.data.country_name))redirect('/account?error=1');
 const c=await supabase();const {data,error}=await c.auth.getUser();if(error||!data.user)redirect('/login');
 const d=v.data;const display_name=[d.first_name,d.middle_name,d.last_name].join(' ').slice(0,120);
 const result=await c.from('profiles').update({...d,display_name}).eq('id',data.user.id).select('id').single();
 if(result.error)redirect('/account?error=1');redirect('/account?saved=1');
}
export async function reset(form:FormData){const v=emailSchema.safeParse(form.get('email'));if(!v.success)redirect('/forgot-password?error=1');const c=await supabase();await c.auth.resetPasswordForEmail(v.data,{redirectTo:callback('/auth/callback?mode=recovery')});redirect('/forgot-password?sent=1');}
export async function verifyRecoveryCode(form:FormData){
 const v=z.object({email:emailSchema,token:z.string().trim().regex(/^[0-9]{6,12}$/)}).safeParse(Object.fromEntries(form));
 if(!v.success)redirect('/forgot-password?sent=1&error=1');
 const c=await supabase();const {error}=await c.auth.verifyOtp({email:v.data.email,token:v.data.token,type:'recovery'});
 if(error)redirect('/forgot-password?sent=1&error=1');redirect('/reset-password');
}
export async function changePassword(form:FormData){const v=fresh.safeParse(form.get('password'));if(!v.success)redirect('/reset-password?error=1');const c=await supabase();const {data,error:e}=await c.auth.getUser();if(e||!data.user)redirect('/login');const {error}=await c.auth.updateUser({password:v.data});if(error)redirect('/reset-password?error=1');await c.auth.signOut();redirect('/login?changed=1');}
export async function oauth(form:FormData){const provider=z.enum(['google','facebook']).safeParse(form.get('provider'));if(!provider.success)redirect('/login?error=1');if(String(form.get('intent')??'')==='register'){const settingsClient=await archive();const {data:registration,error:registrationError}=await settingsClient.from('site_settings').select('value').eq('key','registration_settings').eq('is_public',true).maybeSingle();const settings=registration?.value as {enabled?:boolean;allow_social?:boolean}|null;if(registrationError||settings?.enabled===false||settings?.allow_social===false)redirect('/register?closed=1');}const c=await supabase();const {data,error}=await c.auth.signInWithOAuth({provider:provider.data,options:{redirectTo:callback('/auth/callback?next='+encodeURIComponent(safeReturnPath(form.get('next'))))}});if(error||!data.url)redirect('/login?oauth_error=1');redirect(data.url);}
export async function logout(){const c=await supabase();await c.auth.signOut({scope:'local'});redirect('/');}
