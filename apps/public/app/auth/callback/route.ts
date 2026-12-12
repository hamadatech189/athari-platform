import {NextRequest,NextResponse} from 'next/server';
import {supabase} from '../../../lib/supabase';
import {siteUrl} from '../../../lib/site-url';
export async function GET(request:NextRequest){const code=request.nextUrl.searchParams.get('code');const recovery=request.nextUrl.searchParams.get('mode')==='recovery';const c=await supabase();if(code){const {error}=await c.auth.exchangeCodeForSession(code);if(!error)return NextResponse.redirect(siteUrl(recovery?'/reset-password':'/account'));}return NextResponse.redirect(siteUrl('/login?error=1'));}
