'use server';
import {redirect} from 'next/navigation';
import {z} from 'zod';
import {requireAccount} from '../../lib/require-account';
import {supabase} from '../../lib/supabase';
const uid=z.string().uuid();
function courseSlug(form:FormData){const slug=String(form.get('slug')??'');return /^[\p{L}\p{N}_-]{1,220}$/u.test(slug)?slug:'';}
export async function requestEnrollment(form:FormData){const slug=courseSlug(form),id=uid.safeParse(form.get('course_id'));if(!slug||!id.success)redirect('/courses');if(form.get('confirm')!=='on')redirect('/courses/'+encodeURIComponent(slug)+'?error=1');const path='/courses/'+encodeURIComponent(slug);await requireAccount(path);const c=await supabase();const {error}=await c.rpc('request_course_enrollment',{p_course:id.data});redirect(path+(error?'?error=1':'?requested=1'));}
export async function cancelEnrollment(form:FormData){const slug=courseSlug(form),id=uid.safeParse(form.get('request_id'));if(!slug||!id.success)redirect('/account/courses');const path='/courses/'+encodeURIComponent(slug);await requireAccount(path);const c=await supabase();const {error}=await c.rpc('cancel_course_enrollment',{p_request:id.data});redirect(path+(error?'?error=1':'?cancelled=1'));}
export async function completeReading(form:FormData){const slug=courseSlug(form),id=uid.safeParse(form.get('lesson_id'));if(!slug||!id.success)redirect('/account/courses');const path='/courses/'+encodeURIComponent(slug)+'/learn/'+id.data;await requireAccount(path);const c=await supabase();const {error}=await c.rpc('complete_course_reading',{p_lesson:id.data});redirect(path+(error?'?error=1':'?completed=1'));}
