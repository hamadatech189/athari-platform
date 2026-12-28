import test from 'node:test';import assert from 'node:assert/strict';
const enabled=process.env.ATHARI_HTTP_TEST==='1';
const get=(base,path,opts={})=>fetch(base+path,{redirect:'manual',signal:AbortSignal.timeout(120000),...opts});
test('anonymous fatwa search redirects safely and preserves query, or reports planned maintenance',{skip:!enabled},async()=>{
 const base='http://localhost:3000';
 const path='/fatwas?q='+encodeURIComponent('حكم الصلاة');
 const r=await get(base,path);
 if(process.env.ATHARI_EXPECT_MAINTENANCE==='1'){assert.equal(r.status,503);assert.ok(r.headers.get('retry-after'));return;}
 assert.ok([303,307,308].includes(r.status));
 const target=new URL(r.headers.get('location'),base);
 assert.equal(target.pathname,'/login');
 const next=new URL(target.searchParams.get('next'),base);
 assert.equal(next.pathname,'/fatwas');
 assert.equal(next.searchParams.get('q'),'حكم الصلاة');
});
test('operations and export are inaccessible without admin session',{skip:!enabled},async()=>{for(const path of ['/operations','/api/owner-export']){const r=await get('http://localhost:3001',path);assert.ok([303,307,308,401,403].includes(r.status),`${path} ${r.status}`);}});
test('analytics cross-origin denied, anonymous valid request ignored',{skip:!enabled},async()=>{const base='http://localhost:3000',opts={method:'POST',headers:{origin:'https://example.invalid','content-type':'application/json'},body:JSON.stringify({kind:'visit',target:'site'})};assert.equal((await get(base,'/api/engagement',opts)).status,403);opts.headers.origin=base;assert.equal((await get(base,'/api/engagement',opts)).status,204);});
