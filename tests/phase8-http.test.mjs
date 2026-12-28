import test from 'node:test';
import assert from 'node:assert/strict';
// Run only against local test servers. No credentials or write operations.
const enabled=process.env.ATHARI_HTTP_TEST==='1';
const pub='http://localhost:3000', admin='http://localhost:3001';
async function get(base,path,options={}){return fetch(base+path,{redirect:'manual',signal:AbortSignal.timeout(120000),...options});}
function noStore(r){assert.match(r.headers.get('cache-control')??'',/no-store/i);}
test('public homepage and security headers',{skip:!enabled},async()=>{const r=await get(pub,'/');assert.equal(r.status,process.env.ATHARI_EXPECT_MAINTENANCE==='1'?503:200);if(process.env.ATHARI_EXPECT_MAINTENANCE==='1'){assert.ok(r.headers.get('retry-after'));noStore(r);}assert.equal(r.headers.get('x-content-type-options'),'nosniff');assert.equal(r.headers.get('x-frame-options'),'DENY');await r.text();});
test('anonymous admin access redirects to login',{skip:!enabled},async()=>{for(const p of ['/secure-panel','/content','/users','/media','/settings']){const r=await get(admin,p);assert.ok([303,307,308].includes(r.status),`${p}: ${r.status}`);assert.match(new URL(r.headers.get('location'),admin).pathname,/^\/(login|sign-in)$/);assert.match(r.headers.get('x-robots-tag')??'',/noindex/);noStore(r);}});
test('anonymous favorite access and cross-origin mutation rejection',{skip:!enabled},async()=>{const r=await get(pub,'/api/favorite');assert.equal(r.status,200);assert.deepEqual(await r.json(),{signedIn:false,ids:[]});noStore(r);const denied=await get(pub,'/api/favorite',{method:'POST',headers:{origin:'https://example.invalid','content-type':'application/json'},body:'{}'});assert.equal(denied.status,403);});
test('invalid media and series identifiers rejected',{skip:!enabled},async()=>{for(const p of ['/api/listen?id=bad','/api/series-queue?id=bad']){assert.equal((await get(pub,p)).status,400);}});
test('development indexing disabled and PWA shell available',{skip:!enabled},async()=>{const r=await get(pub,'/robots.txt');assert.equal(r.status,200);assert.match(await r.text(),/Disallow:\s*\//i);for(const p of ['/sitemap.xml','/manifest.webmanifest','/offline.html','/athari-sw.js'])assert.equal((await get(pub,p)).status,200,p);});
test('reading progress rejects cross-origin writes before authentication',{skip:!enabled},async()=>{
 const denied=await get(pub,'/api/reading-progress',{method:'POST',headers:{origin:'https://example.invalid','content-type':'application/json'},body:'{}'});
 assert.equal(denied.status,403);
 noStore(denied);
});
