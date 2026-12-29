"use server";
import {redirect} from 'next/navigation';
import {cookies} from 'next/headers';
import {SESSION_MODE_COOKIE} from '../lib/session-cookie';
import {z} from 'zod';
import {supabase} from '../lib/supabase';
import {siteUrl} from '../lib/site-url';
import {safeReturnPath} from '../lib/return-path.mjs';
import {archive} from '../lib/archive';
import {profileSchema,isSupportedCountry,needsPrivacy,profileFields,isSuspended} from '../lib/member-profile';
import {authProviderSettings} from '../lib/auth-provider-settings';
import {strongPassword} from '../lib/password-policy.mjs';
const emailSchema=z.string().trim().email().max(254);
const credentials=z.object({email:emailSchema,password:z.string().min(1).max(128)});
const fresh=z.string().min(12).max(128).refine(strongPassword);
function callback(path:string){return siteUrl(path).toString();}
export async function login(form:FormData){const next=safeReturnPath(form.get('next'));const errorPath='/login?error=1&next='+encodeURIComponent(next);const v=credentials.safeParse(Object.fromEntries(form));if(!v.success)redirect(errorPath);const keep=form.get('remember')==='on';const settings=await (await archive()).from('site_settings').select('value').eq('key','registration_settings').eq('is_public',true).maybeSingle();const days=Math.max(1,Math.min(30,Number(settings.data?.value?.remember_days)||30));const jar=await cookies();jar.set(SESSION_MODE_COOKIE,keep?'remember:'+days:'session',{httpOnly:true,sameSite:'lax',secure:process.env.NODE_ENV==='production',path:'/',...(keep?{maxAge:days*24*60*60}:{})});const c=await supabase();const {data,error}=await c.auth.signInWithPassword(v.data);if(error){const code=error.code;if(code==='email_not_confirmed')redirect('/login?unconfirmed=1&next='+encodeURIComponent(next));if(code==='over_request_rate_limit'||error.status===429)redirect('/login?rate=1&next='+encodeURIComponent(next));redirect(errorPath);}if(data.user){const {data:profile}=await c.from('profiles').select(profileFields).eq('id',data.user.id).maybeSingle();if(isSuspended(profile)){await c.auth.signOut();redirect('/login?blocked=1');}await c.rpc('record_member_login');if(needsPrivacy(profile))redirect('/account?privacy=1');}redirect(next);}
export async function register(form:FormData){
 const v=credentials.extend({password:fresh,confirm_password:fresh,consent:z.literal('on'),website:z.literal('')}).merge(profileSchema).safeParse(Object.fromEntries(form));
 if(!v.success||v.data.password!==v.data.confirm_password||!isSupportedCountry(v.data.country_code,v.data.country_name))redirect('/register?error=1');
 const settingsClient=await archive();const {data:registration,error:registrationError}=await settingsClient.from('site_settings').select('value').eq('key','registration_settings').eq('is_public',true).maybeSingle();
 if(registrationError||((registration?.value as {enabled?:boolean}|null)?.enabled===false))redirect('/register?closed=1');
 if(v.data.password.length<Math.max(12,Math.min(24,Number(registration?.value?.password_min_length)||12)))redirect('/register?error=1');
 const c=await supabase();const d=v.data;const display_name=[d.first_name,d.middle_name,d.last_name].join(' ').slice(0,120);
 const {error}=await c.auth.signUp({email:d.email,password:d.password,options:{data:{display_name,first_name:d.first_name,middle_name:d.middle_name,last_name:d.last_name,phone:d.phone,country_code:d.country_code,country_name:d.country_name,administrative_area:d.administrative_area,locality:d.locality,birth_date:d.birth_date,gender:d.gender,privacy_consent:true},emailRedirectTo:callback('/auth/callback')}});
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
export async function changePassword(form:FormData){const v=z.object({password:fresh,confirm_password:fresh}).safeParse(Object.fromEntries(form));if(!v.success||v.data.password!==v.data.confirm_password)redirect('/reset-password?error=1');const c=await supabase();const settings=await c.from('site_settings').select('value').eq('key','registration_settings').eq('is_public',true).maybeSingle();if(v.data.password.length<Math.max(12,Math.min(24,Number(settings.data?.value?.password_min_length)||12)))redirect('/reset-password?error=1');const {data,error:e}=await c.auth.getUser();if(e||!data.user)redirect('/login');const {error}=await c.auth.updateUser({password:v.data.password});if(error)redirect('/reset-password?error=1');await c.auth.signOut({scope:'global'});redirect('/login?changed=1');}
export async function oauth(form:FormData){const provider=z.enum(['google','facebook']).safeParse(form.get('provider'));if(!provider.success)redirect('/login?error=1');const available=await authProviderSettings();if(!available[provider.data])redirect('/login?oauth_error=1');if(String(form.get('intent')??'')==='register'){const settingsClient=await archive();const {data:registration,error:registrationError}=await settingsClient.from('site_settings').select('value').eq('key','registration_settings').eq('is_public',true).maybeSingle();const settings=registration?.value as {enabled?:boolean;allow_social?:boolean}|null;if(registrationError||settings?.enabled===false||settings?.allow_social===false)redirect('/register?closed=1');if(form.get('consent')!=='on')redirect('/register?error=1');}const c=await supabase();const {data,error}=await c.auth.signInWithOAuth({provider:provider.data,options:{redirectTo:callback('/auth/callback?next='+encodeURIComponent(safeReturnPath(form.get('next'))))}});if(error||!data.url)redirect('/login?oauth_error=1');redirect(data.url);}
export async function logout(){const c=await supabase();await c.auth.signOut({scope:'local'});(await cookies()).delete(SESSION_MODE_COOKIE);redirect('/');}

export async function acceptPrivacy(form:FormData){
 if(form.get('consent')!=='on')redirect('/account?privacy=1');
 const c=await supabase();const {data:{user},error:e}=await c.auth.getUser();if(e||!user)redirect('/login');
 const {error}=await c.rpc('accept_member_privacy');
 if(error)redirect('/account?privacy=1&error=1');redirect('/account?saved=1');
}
export async function updateAvatar(form:FormData){
 const image=form.get('avatar');if(!(image instanceof File)||!['image/jpeg','image/png','image/webp'].includes(image.type)||image.size<12||image.size>2*1024*1024)redirect('/account?avatar_error=1');
 const bytes=new Uint8Array(await image.arrayBuffer());
 const jpeg=bytes[0]===0xff&&bytes[1]===0xd8&&bytes[2]===0xff;
 const png=bytes.slice(0,8).join(',')==='137,80,78,71,13,10,26,10';
 const webp=String.fromCharCode(...bytes.slice(0,4))==='RIFF'&&String.fromCharCode(...bytes.slice(8,12))==='WEBP';
 if((image.type==='image/jpeg'&&!jpeg)||(image.type==='image/png'&&!png)||(image.type==='image/webp'&&!webp))redirect('/account?avatar_error=1');
 const c=await supabase();const {data:{user},error:e}=await c.auth.getUser();if(e||!user)redirect('/login');
 const path=user.id+'/avatar';
 const uploaded=await c.storage.from('athari-avatars').upload(path,bytes,{contentType:image.type,upsert:true,cacheControl:'0'});
 if(uploaded.error)redirect('/account?avatar_error=1');
 const {error}=await c.from('profiles').update({avatar_path:path}).eq('id',user.id);if(error)redirect('/account?avatar_error=1');redirect('/account?saved=1');
}

export async function resendConfirmation(form:FormData){
 const email=emailSchema.safeParse(form.get('email'));if(!email.success)redirect('/login?error=1');
 const c=await supabase();await c.auth.resend({type:'signup',email:email.data,options:{emailRedirectTo:callback('/auth/callback')}});
 redirect('/login?sent=1');
}
