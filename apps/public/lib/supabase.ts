import { createServerClient } from '@supabase/ssr';
import { cookies } from 'next/headers';
import {SESSION_MODE_COOKIE,authCookieOptions} from './session-cookie';
export async function supabase() {
 const store = await cookies();
 return createServerClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!, {
  cookieOptions: {name: 'athari-public-auth', sameSite: 'lax', httpOnly: true, secure: process.env.NODE_ENV === 'production'},
  cookies: {getAll: () => store.getAll(), setAll(values) {try {for (const {name,value,options} of values) store.set(name,value,authCookieOptions(name,options,store.get(SESSION_MODE_COOKIE)?.value));} catch { /* Proxy refreshes cookies for read-only components. */ } } }
 });
}
