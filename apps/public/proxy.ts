import { createServerClient } from '@supabase/ssr';
import { NextResponse, type NextRequest } from 'next/server';
export async function proxy(request: NextRequest) {
 let response = NextResponse.next({request});
 const client = createServerClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!, {
 cookieOptions: {name:'athari-public-auth', sameSite:'lax', httpOnly:true, secure:process.env.NODE_ENV==='production'},
 cookies: {getAll:()=>request.cookies.getAll(),setAll(values){for(const {name,value} of values) request.cookies.set(name,value); response=NextResponse.next({request}); for(const {name,value,options} of values) response.cookies.set(name,value,options);}}
 });
 // Maintenance is a public presentation mode, not an authorization boundary.
 if((request.method==='GET'||request.method==='HEAD')&&!request.nextUrl.pathname.startsWith('/api/')&&!request.nextUrl.pathname.startsWith('/auth/')){
  const setting=await client.from('site_settings').select('value').eq('key','site_identity').eq('is_public',true).maybeSingle();
  const value=setting.data?.value;
  if(!setting.error&&value?.maintenance===true){const escape=(s:string)=>s.replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]??c));const message=escape(typeof value.maintenance_message==='string'?value.maintenance_message.slice(0,500):'نعمل على تحسين المنصة.');return new NextResponse(`<!doctype html><html lang="ar" dir="rtl"><meta charset="utf-8"><meta name="viewport" content="width=device-width"><title>صيانة مؤقتة</title><body style="font-family:system-ui;background:#101e36;color:#fff;display:grid;place-items:center;min-height:95vh;margin:0"><main style="max-width:36rem;padding:2rem;text-align:center"><h1>صيانة مؤقتة</h1><p>${message}</p></main></body></html>`,{status:503,headers:{'Content-Type':'text/html; charset=utf-8','Retry-After':'300','Cache-Control':'no-store'}});}
 }
 await client.auth.getClaims();
 response.headers.set('Cache-Control','private, no-store');
 return response;
}
export const config={matcher:['/((?!_next/static|_next/image|favicon.ico|robots\\.txt|sitemap\\.xml|athari-sw\\.js|offline\\.html|offline-library\\.js|manifest\\.webmanifest|.*\\.(?:svg|png|jpg|jpeg|gif|webp)$).*)']};
