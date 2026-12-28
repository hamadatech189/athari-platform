import {redirect} from 'next/navigation';
import {supabase} from './supabase';
import {profileComplete,profileFields,needsPrivacy,isSuspended} from './member-profile';
import {safeReturnPath} from './return-path.mjs';
export async function requireAccount(nextPath='/account'){
 const client=await supabase();
 const {data,error}=await client.auth.getUser();
 if(error||!data.user)redirect(`/login?next=${encodeURIComponent(safeReturnPath(nextPath))}`);
 const profile=await client.from('profiles').select(profileFields).eq('id',data.user.id).maybeSingle();
 if(isSuspended(profile.data))redirect('/login?blocked=1');
 if(needsPrivacy(profile.data))redirect('/account?privacy=1');
 if(!profileComplete(profile.data))redirect('/account?complete=1');
 return data.user;
}
