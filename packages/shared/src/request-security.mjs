import {randomBytes, createHash} from 'node:crypto';
// CSP nonces are regenerated for every server-rendered document. Never use a
// request-provided nonce, host string, or unvalidated configuration in the policy.
export const requestNonce=()=>randomBytes(18).toString('base64');
function origin(value){
 try { const u=new URL(value);return ['https:','http:'].includes(u.protocol)&&!u.username&&!u.password?u.origin:null; } catch {return null;}
}
export function securityPolicy(nonce,{development=false,supabaseUrl='',r2Account='',publicSite=false}={}){
 if(!/^[A-Za-z0-9+/]{24}$/.test(nonce))throw Error('Invalid CSP nonce');
 const api=origin(supabaseUrl);
 const storage= /^[0-9a-f]{32}$/i.test(r2Account)?'https://'+r2Account+'.r2.cloudflarestorage.com':null;
 const local=api?.startsWith('http://')?api:null;
 const connect=["'self'",api,api?.startsWith('https:')?api.replace('https:','wss:'):null,storage,publicSite?'https://www.youtube.com':null,publicSite?'https://www.youtube-nocookie.com':null,development?'ws:':null].filter(Boolean).join(' ');
 return [
 "default-src 'self'",
 "script-src 'self' 'nonce-"+nonce+"' 'strict-dynamic'"+(development?" 'unsafe-eval'":''),
 // Existing owner-defined theme variables and component inline sizing require style attributes.
 "style-src 'self' 'unsafe-inline'",
 "img-src 'self' data: blob: https:"+(local?' '+local:''),
 "font-src 'self' data:",
 "media-src 'self' blob: https:"+(local?' '+local:''),
 "frame-src 'self' blob: https:"+(local?' '+local:''),
 "connect-src "+connect,
 "worker-src 'self' blob:",
 "manifest-src 'self'",
 "form-action 'self'",
 "base-uri 'self'","object-src 'none'","frame-ancestors 'none'"
 ].join('; ');
}
export function allowedMutation(method,originHeader,fetchSite,requestOrigin){
 if(['GET','HEAD','OPTIONS'].includes(method.toUpperCase()))return true;
 if(fetchSite==='cross-site')return false;
 if(!originHeader)return true; // Non-browser clients still require authenticated API authorization.
 const supplied=origin(originHeader),expected=origin(requestOrigin);
 return supplied!==null&&expected!==null&&supplied===expected&&originHeader===supplied;
}
// Bounded per-process defence in depth. Supabase Auth and deployment firewall
// remain the distributed enforcement layers; this is not a global quota.
const buckets=new Map();
export function consumeSensitiveRequest(key,now=Date.now(),limit=12,windowMs=60000){
 const digest=createHash('sha256').update(key).digest('hex');
 const row=buckets.get(digest);
 if(row&&row.until>now){if(row.count>=limit)return false;row.count++;return true;}
 if(buckets.size>=4096){
   for(const [id,item] of buckets)if(item.until<=now)buckets.delete(id);
   if(buckets.size>=4096)return false;
 }
 buckets.set(digest,{count:1,until:now+windowMs});return true;
}

const publicRoots=new Set(['about','account','achievements','ask-fatwa','audio','auth','articles','books','clips','contact','copyright','courses','exams','fatwas','forgot-password','lessons','library','live','login','notifications','privacy','register','reset-password','search','series','tasbeeh','terms','transcripts','verify-certificate','video','api','icon.png','robots.txt','sitemap.xml','manifest.webmanifest','offline.html','athari-sw.js','offline-library.js','sw.js','.well-known','_next']);
export function knownPublicPath(path){return path==='/'||publicRoots.has(path.split('/')[1]);}
export function errorDocument(code){
 const title=code===404?'الصفحة غير موجودة':code===403?'الوصول مرفوض':'تعذر إتمام الطلب';
 const detail=code===404?'ربما تغيّر عنوان الصفحة أو لم تعد متاحة.':'تحقق من الصلاحية أو حاول مرة أخرى.';
 // Fixed strings exclusively; never place request data, SQL, or stack traces here.
 return '<!doctype html><html lang="ar" dir="rtl"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>'+title+' | تراث الشيخ إمام بن علي الأثري</title><style>body{margin:0;padding:24px;min-height:100vh;box-sizing:border-box;display:grid;place-items:center;background:#f5f2ea;color:#242b35;font-family:Tahoma,Arial,sans-serif;line-height:1.8}main{box-sizing:border-box;max-width:540px;width:100%;padding:40px;border:1px solid #ddd7cb;border-top:4px solid #c5a66a;border-radius:24px;background:#fff;box-shadow:0 16px 40px #101e3615}small{color:#79572b;font-weight:bold}.code{font-size:56px;font-weight:bold;color:#79572b;margin:12px 0}h1{font-size:28px;margin:0}a{display:inline-block;padding:12px 18px;border-radius:10px;background:#111c32;color:white;text-decoration:none}@media(prefers-color-scheme:dark){body{background:#101827;color:#f5f2ea}main{background:#1d2b45;border-color:#3a4961;border-top-color:#c5a66a}small,.code{color:#e8d0a0}a{background:#e1c487;color:#111c32}}@media(max-width:400px){main{padding:23px}}</style></head><body><main><small>تراث الشيخ إمام بن علي الأثري</small><p class="code">'+String(code)+'</p><h1>'+title+'</h1><p>'+detail+'</p><a href="/">العودة إلى البداية</a></main></body></html>';
}
