import type {CookieOptions} from '@supabase/ssr';
export const SESSION_MODE_COOKIE='athari-public-session-mode';
export function authCookieOptions(name:string,options:CookieOptions,mode:string|undefined){
 // Never turn a deletion into a persistent cookie, and leave the PKCE verifier's lifetime alone.
 if(!name.startsWith('athari-public-auth')||name.includes('code-verifier')||options.maxAge===0)return options;
 if(mode==='session'){const rest={...options};delete rest.maxAge;delete rest.expires;return rest;}
 if(mode==='remember'){const rest={...options,maxAge:30*24*60*60};delete rest.expires;return rest;}
 return options;
}
