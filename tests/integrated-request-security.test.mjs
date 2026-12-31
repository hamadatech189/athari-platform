import test from 'node:test';
import assert from 'node:assert/strict';
import {requestNonce,securityPolicy,allowedMutation,consumeSensitiveRequest} from '../packages/shared/src/request-security.mjs';
test('per-request nonces and production CSP prevent unsigned inline script',()=>{
 const a=requestNonce(),b=requestNonce();assert.notEqual(a,b);
 const p=securityPolicy(a,{supabaseUrl:'https://example.supabase.co',publicSite:true});
 assert.match(p,/script-src 'self' 'nonce-[^']+' 'strict-dynamic'/);
 assert.doesNotMatch(p,/script-src[^;]*unsafe-inline|unsafe-eval/);
 assert.match(p,/frame-ancestors 'none'/);assert.match(p,/object-src 'none'/);
 assert.match(p,/connect-src[^;]*https:\/\/example\.supabase\.co/);
 assert.throws(()=>securityPolicy("unsafe'; script-src *"));
 assert.doesNotMatch(securityPolicy(a,{supabaseUrl:"https://bad.example'; script-src *"}),/script-src \*/);
});
test('reject browser cross-origin unsafe methods, allow same-origin forms and GET OAuth callback',()=>{
 const o='https://imam-alathri.cc';
 assert.equal(allowedMutation('POST',o,'same-origin',o),true);
 assert.equal(allowedMutation('POST','https://other.example','same-site',o),false);
 assert.equal(allowedMutation('POST',null,'cross-site',o),false);
 assert.equal(allowedMutation('DELETE','null','same-origin',o),false);
 assert.equal(allowedMutation('GET','https://accounts.google.com','cross-site',o),true);
});
test('bounded sensitive request limiter rejects excess and expires',()=>{
 const id='test-rate-'+requestNonce();
 assert.equal(consumeSensitiveRequest(id,1000,2,1000),true);
 assert.equal(consumeSensitiveRequest(id,1001,2,1000),true);
 assert.equal(consumeSensitiveRequest(id,1002,2,1000),false);
 assert.equal(consumeSensitiveRequest(id,2001,2,1000),true);
});
test('unknown public top-level URL can return actual branded 404 before React streaming',async()=>{
 const {knownPublicPath,errorDocument}=await import('../packages/shared/src/request-security.mjs');
 for(const p of ['/','/books/test','/video/test','/auth/callback','/api/site-icon','/courses/example','/account/certificates/x','/verify-certificate/x'])assert.equal(knownPublicPath(p),true,p);
 assert.equal(knownPublicPath('/not-a-route'),false);assert.match(errorDocument(404),/الصفحة غير موجودة/);assert.doesNotMatch(errorDocument(404),/stack|credential/i);
});
