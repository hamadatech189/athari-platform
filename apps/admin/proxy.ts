import { createServerClient } from '@supabase/ssr';
import { NextResponse, type NextRequest } from 'next/server';
import {requestNonce,securityPolicy,allowedMutation,consumeSensitiveRequest} from '@athari/shared/request-security';
export async function proxy(request: NextRequest) {
 const nonce=requestNonce();
 const csp=securityPolicy(nonce,{development:process.env.NODE_ENV==='development',supabaseUrl:process.env.NEXT_PUBLIC_SUPABASE_URL,r2Account:process.env.R2_ACCOUNT_ID,publicSite:false});
 const requestHeaders=new Headers(request.headers);
 requestHeaders.set('x-nonce',nonce);
 requestHeaders.set('Content-Security-Policy',csp);
 const finalize=(response:NextResponse)=>{response.headers.set('Content-Security-Policy',csp);response.headers.set('Cache-Control','private, no-store');return response;};
 if(!allowedMutation(request.method,request.headers.get('origin'),request.headers.get('sec-fetch-site'),request.nextUrl.origin))return finalize(NextResponse.json({error:'الطلب غير مصرح به.'},{status:403}));
 if(request.method==='POST'&&/^\/(?:login|sign-in|register|forgot-password|reset-password|mfa|change-password)\/?$/.test(request.nextUrl.pathname)){
  const ip=process.env.VERCEL_ENV?request.headers.get('x-vercel-forwarded-for'):null;
  if(ip&&!consumeSensitiveRequest('admin:'+ip.slice(0,128)))return finalize(NextResponse.json({error:'تجاوزت عدد المحاولات. انتظر دقيقة وأعد المحاولة.'},{status:429,headers:{'Retry-After':'60'}}));
 }
 const forward=()=>NextResponse.next({request:{headers:requestHeaders}});
 let response=forward();
 const client = createServerClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!, {
 cookieOptions: {name:'athari-admin-auth', sameSite:'lax', httpOnly:true, secure:process.env.NODE_ENV==='production'},
 cookies: {getAll:()=>request.cookies.getAll(),setAll(values){for(const {name,value} of values) request.cookies.set(name,value); requestHeaders.set('cookie',request.headers.get('cookie')??''); response=forward(); for(const {name,value,options} of values) response.cookies.set(name,value,options);}}
 });
 await client.auth.getClaims();
 return finalize(response);
}
export const config={matcher:['/((?!_next/static|_next/image|favicon.ico|.*\\.(?:svg|png|jpg|jpeg|gif|webp)$).*)']};
