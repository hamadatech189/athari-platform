'use server';
import {redirect} from 'next/navigation';import {z} from 'zod';import {requireAccount} from '../../../lib/require-account';import {supabase} from '../../../lib/supabase';
export async function requestCertificate(f:FormData){await requireAccount('/account/certificates');const p=z.string().uuid().safeParse(f.get('course_id'));if(!p.success)redirect('/account/certificates?error=1');const c=await supabase();const r=await c.rpc('request_course_certificate',{p_course:p.data});if(r.error)redirect('/account/certificates?error=1');redirect('/account/certificates?saved=1');}
