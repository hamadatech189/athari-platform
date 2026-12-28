import {cache} from 'react';
// This endpoint exposes only public Auth provider flags, never OAuth client secrets.
export const authProviderSettings=cache(async()=>{
 try{
  const base=process.env.NEXT_PUBLIC_SUPABASE_URL,key=process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
  if(!base||!key)throw new Error('Missing Auth settings');
  const res=await fetch(new URL('/auth/v1/settings',base),{headers:{apikey:key},next:{revalidate:60},signal:AbortSignal.timeout(5000)});
  if(!res.ok)throw new Error('Auth settings unavailable');
  const v=await res.json() as {external?:Record<string,boolean>};
  return {google:v.external?.google===true,facebook:v.external?.facebook===true,known:true};
 }catch{return {google:false,facebook:false,known:false};}
});
