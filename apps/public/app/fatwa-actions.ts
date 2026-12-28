'use server';
import {redirect} from 'next/navigation';
import {cookies} from 'next/headers';
import {randomBytes,createHash} from 'node:crypto';
import {z} from 'zod';
import {supabase} from '../lib/supabase';
export async function submitFatwaQuestion(form:FormData){
 const schema=z.object({
  full_name:z.string().trim().max(160).refine(v=>v.length===0||v.length>=2),
  email:z.string().email().max(254).or(z.literal('')),
  phone:z.string().trim().max(24).optional(),
  topic:z.string().trim().min(3).max(220),
  category_id:z.string().uuid().optional().or(z.literal('')),
  question:z.string().trim().min(10).max(12000),
  consent:z.literal('on')
 });
 const v=schema.safeParse(Object.fromEntries(form));
 if(!v.success)redirect('/ask-fatwa?error=1');
 const c=await supabase();const {data:{user}}=await c.auth.getUser();
 const token=randomBytes(24).toString('hex');
 const tracking_hash=createHash('sha256').update(token).digest('hex');
 const {error}=await c.from('fatwa_submissions').insert({
  user_id:user?.id??null,full_name:v.data.full_name||'سائل مجهول',email:v.data.email,
  phone:v.data.phone||null,topic:v.data.topic,category_id:v.data.category_id||null,
  question:v.data.question,tracking_hash
 });
 if(error)redirect('/ask-fatwa?error=1');
 const jar=await cookies();jar.set('athari-fatwa-tracking',token,{httpOnly:true,secure:process.env.NODE_ENV==='production',sameSite:'strict',path:'/ask-fatwa',maxAge:600});
 redirect('/ask-fatwa?sent=1');
}

export async function trackFatwa(form:FormData){
 const token=String(form.get('tracking_code')??'').trim().toLowerCase();
 if(!/^[a-f0-9]{48}$/.test(token))redirect('/ask-fatwa/track?invalid=1');
 const jar=await cookies();jar.set('athari-fatwa-tracking',token,{httpOnly:true,secure:process.env.NODE_ENV==='production',sameSite:'strict',path:'/ask-fatwa',maxAge:600});
 redirect('/ask-fatwa/track?lookup=1');
}
