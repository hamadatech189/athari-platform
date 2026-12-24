'use server';
import {redirect} from 'next/navigation';
import {z} from 'zod';
import {supabase} from '../lib/supabase';
export async function submitFatwaQuestion(form:FormData){
 const schema=z.object({
  full_name:z.string().trim().min(2).max(160),
  email:z.string().email().max(254),
  phone:z.string().trim().max(24).optional(),
  topic:z.string().trim().min(3).max(220),
  category_id:z.string().uuid().optional().or(z.literal('')),
  question:z.string().trim().min(10).max(12000)
 });
 const v=schema.safeParse(Object.fromEntries(form));
 if(!v.success)redirect('/ask-fatwa?error=1');
 const c=await supabase();const {data:{user}}=await c.auth.getUser();
 const {error}=await c.from('fatwa_submissions').insert({
  user_id:user?.id??null,full_name:v.data.full_name,email:v.data.email,
  phone:v.data.phone||null,topic:v.data.topic,category_id:v.data.category_id||null,
  question:v.data.question
 });
 if(error)redirect('/ask-fatwa?error=1');
 redirect('/ask-fatwa?sent=1');
}
