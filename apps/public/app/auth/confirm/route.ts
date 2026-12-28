import {NextRequest,NextResponse} from 'next/server';
import {supabase} from '../../../lib/supabase';
import {siteUrl} from '../../../lib/site-url';
export async function GET(request:NextRequest){const token_hash=request.nextUrl.searchParams.get('token_hash');const type=request.nextUrl.searchParams.get('type');if(token_hash&&(type==='email'||type==='signup'||type==='recovery')){const c=await supabase();const {error}=await c.auth.verifyOtp({token_hash,type});if(!error)return NextResponse.redirect(siteUrl(type==='recovery'?'/reset-password':'/account'));}return NextResponse.redirect(siteUrl('/login?error=1'));}
