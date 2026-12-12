"use server";
import {redirect} from 'next/navigation';
import {z} from 'zod';
import {supabase} from '../lib/supabase';
import {siteUrl} from '../lib/site-url';
const emailSchema=z.string().email().max(254);
const credentials=z.object({email:emailSchema,password:z.string().min(1).max(128)});
const profileSchema=z.object({display_name:z.string().trim().min(2).max(120),phone:z.string().trim().regex(/^\+?[0-9]{7,15}$/),country:z.string().trim().min(2).max(80)});
const fresh=z.string().min(12).max(128);
function callback(path:string){return siteUrl(path).toString();}
export async function login(form:FormData){const v=credentials.safeParse(Object.fromEntries(form));if(!v.success)redirect('/login?error=1');const c=await supabase();const {error}=await c.auth.signInWithPassword(v.data);if(error)redirect('/login?error=1');redirect('/account');}
export async function register(form:FormData){const v=credentials.extend({password:fresh,confirm_password:fresh}).merge(profileSchema).safeParse(Object.fromEntries(form));if(!v.success||v.data.password!==v.data.confirm_password)redirect('/register?error=1');const c=await supabase();const {email,password,display_name,phone,country}=v.data;const {error}=await c.auth.signUp({email,password,options:{data:{display_name,phone,country},emailRedirectTo:callback('/auth/callback')}});if(error)redirect('/register?error=1');redirect('/login?sent=1');}
export async function saveProfile(form:FormData){const v=profileSchema.safeParse(Object.fromEntries(form));if(!v.success)redirect('/account?error=1');const c=await supabase();const {data,error}=await c.auth.getUser();if(error||!data.user)redirect('/login');const result=await c.from('profiles').update(v.data).eq('id',data.user.id).select('id').single();if(result.error)redirect('/account?error=1');redirect('/account?saved=1');}
export async function reset(form:FormData){const v=emailSchema.safeParse(form.get('email'));if(!v.success)redirect('/forgot-password?error=1');const c=await supabase();await c.auth.resetPasswordForEmail(v.data,{redirectTo:callback('/auth/callback?mode=recovery')});redirect('/forgot-password?sent=1');}
export async function changePassword(form:FormData){const v=fresh.safeParse(form.get('password'));if(!v.success)redirect('/reset-password?error=1');const c=await supabase();const {data,error:e}=await c.auth.getUser();if(e||!data.user)redirect('/login');const {error}=await c.auth.updateUser({password:v.data});if(error)redirect('/reset-password?error=1');await c.auth.signOut();redirect('/login?changed=1');}
export async function oauth(form:FormData){const provider=z.enum(['google','facebook']).safeParse(form.get('provider'));if(!provider.success)redirect('/login?error=1');const c=await supabase();const {data,error}=await c.auth.signInWithOAuth({provider:provider.data,options:{redirectTo:callback('/auth/callback')}});if(error||!data.url)redirect('/login?oauth_error=1');redirect(data.url);}
export async function logout(){const c=await supabase();await c.auth.signOut({scope:'local'});redirect('/');}
