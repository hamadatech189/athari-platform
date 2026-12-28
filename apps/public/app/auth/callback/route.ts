import {NextRequest,NextResponse} from 'next/server';
import {supabase} from '../../../lib/supabase';
import {siteUrl} from '../../../lib/site-url';
import {safeReturnPath} from '../../../lib/return-path.mjs';
import {profileComplete,profileFields,needsPrivacy,isSuspended} from '../../../lib/member-profile';

export async function GET(request:NextRequest){
 const code=request.nextUrl.searchParams.get('code');
 const recovery=request.nextUrl.searchParams.get('mode')==='recovery';
 const c=await supabase();
 if(code){
  const {error}=await c.auth.exchangeCodeForSession(code);
  if(!error){
   if(recovery)return NextResponse.redirect(siteUrl('/reset-password'));
   const {data:{user}}=await c.auth.getUser();
   if(user){
    const {data:profile}=await c.from('profiles').select(profileFields).eq('id',user.id).maybeSingle();
    if(isSuspended(profile)){await c.auth.signOut();return NextResponse.redirect(siteUrl('/login?blocked=1'));}
    await c.rpc('record_member_login');
    if(needsPrivacy(profile))return NextResponse.redirect(siteUrl('/account?privacy=1'));
    if(!profileComplete(profile))return NextResponse.redirect(siteUrl('/account?complete=1'));
   }
   return NextResponse.redirect(siteUrl(safeReturnPath(request.nextUrl.searchParams.get('next'))));
  }
 }
 return NextResponse.redirect(siteUrl('/login?error=1'));
}
