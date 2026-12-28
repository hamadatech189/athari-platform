'use server';
import {redirect} from 'next/navigation';
import {supabase} from '../../lib/supabase';

const uuid=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
export async function saveNotificationPreferences(form:FormData){
 const client=await supabase();const {data:{user},error:userError}=await client.auth.getUser();
 if(userError||!user)redirect('/login');
 const preferences={
  new_books:form.has('new_books'),new_transcripts:form.has('new_transcripts'),
  new_audio:form.has('new_audio'),new_video:form.has('new_video'),
  new_fatwas:form.has('new_fatwas'),new_clips:form.has('new_clips'),
  new_series:form.has('new_series'),live_stream:form.has('live_stream'),course_updates:form.has('course_updates'),assessment_reminders:form.has('assessment_reminders'),important_email:form.has('important_email'),
  updated_at:new Date().toISOString()
 };
 const {error}=await client.from('notification_preferences').update(preferences).eq('user_id',user.id);
 redirect(error?'/notifications?error=preferences':'/notifications?saved=1');
}
export async function markNotificationRead(form:FormData){
 const id=String(form.get('id')??'');if(!uuid.test(id))redirect('/notifications?error=invalid');
 const client=await supabase();const {data:{user},error:userError}=await client.auth.getUser();
 if(userError||!user)redirect('/login');
 const {error}=await client.from('user_notifications').update({read_at:new Date().toISOString()}).eq('id',id).eq('user_id',user.id);
 redirect(error?'/notifications?error=read':'/notifications');
}
export async function markAllNotificationsRead(){
 const client=await supabase();const {data:{user},error:userError}=await client.auth.getUser();
 if(userError||!user)redirect('/login');
 const {error}=await client.from('user_notifications').update({read_at:new Date().toISOString()}).eq('user_id',user.id).is('read_at',null);
 redirect(error?'/notifications?error=read':'/notifications?saved=1');
}
