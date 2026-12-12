import { createServerClient } from '@supabase/ssr';
import { NextResponse, type NextRequest } from 'next/server';
export async function proxy(request: NextRequest) {
 let response = NextResponse.next({request});
 const client = createServerClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!, {
 cookieOptions: {name:'athari-admin-auth', sameSite:'lax', httpOnly:true, secure:process.env.NODE_ENV==='production'},
 cookies: {getAll:()=>request.cookies.getAll(),setAll(values){for(const {name,value} of values) request.cookies.set(name,value); response=NextResponse.next({request}); for(const {name,value,options} of values) response.cookies.set(name,value,options);}}
 });
 await client.auth.getClaims();
 response.headers.set('Cache-Control','private, no-store');
 return response;
}
export const config={matcher:['/((?!_next/static|_next/image|favicon.ico|.*\\.(?:svg|png|jpg|jpeg|gif|webp)$).*)']};
