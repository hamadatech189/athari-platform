import {NextRequest,NextResponse} from 'next/server';
import {supabase} from '../../../lib/supabase';
import {siteUrl} from '../../../lib/site-url';
export async function GET(request:NextRequest){
 const code=request.nextUrl.searchParams.get('code');
 const recovery=request.nextUrl.searchParams.get('mode')==='recovery';
 const providerError=request.nextUrl.searchParams.get('error');
 if(providerError)return NextResponse.redirect(siteUrl('/login?oauth_error=1'));
 if(!code)return NextResponse.redirect(siteUrl('/login?error=1'));
 const client=await supabase();
 const {error}=await client.auth.exchangeCodeForSession(code);
 if(error)return NextResponse.redirect(siteUrl('/login?oauth_error=1'));
 const {data:{user},error:userError}=await client.auth.getUser();
 if(userError||!user){await client.auth.signOut({scope:'local'});return NextResponse.redirect(siteUrl('/login?oauth_error=1'));}
 if(recovery)return NextResponse.redirect(siteUrl('/reset-password'));
 // OAuth does not grant student privileges. A verified email and completed
 // profile are checked independently by the account and student access guards.
 return NextResponse.redirect(siteUrl(user.email_confirmed_at?'/account':'/account?complete=1'));
}
