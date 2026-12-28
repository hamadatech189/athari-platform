import {cache} from 'react';
import {archive} from './archive';
// This endpoint exposes only public Auth provider flags, never OAuth client secrets.
export const authProviderSettings=cache(async()=>{
 try{
  const base=process.env.NEXT_PUBLIC_SUPABASE_URL,key=process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
  if(!base||!key)throw new Error('Missing Auth settings');
  const res=await fetch(new URL('/auth/v1/settings',base),{headers:{apikey:key},next:{revalidate:60},signal:AbortSignal.timeout(5000)});
  if(!res.ok)throw new Error('Auth settings unavailable');
  const v=await res.json() as {external?:Record<string,boolean>};
  const c=await archive();const s=await c.from('site_settings').select('value').eq('key','registration_settings').eq('is_public',true).maybeSingle();if(s.error)throw new Error('Registration settings unavailable');const settings=s.data?.value??{};return {google:v.external?.google===true&&settings.allow_google!==false,facebook:v.external?.facebook===true&&settings.allow_facebook!==false,known:true};
 }catch{return {google:false,facebook:false,known:false};}
});
