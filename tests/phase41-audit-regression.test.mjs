import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {safeReturnPath} from '../apps/public/lib/return-path.mjs';
import {parseEnv,validateReleaseEnvironment} from '../scripts/release-preflight.mjs';
const read=p=>readFileSync(new URL('../'+p,import.meta.url),'utf8');
test('login return paths preserve local URL and reject external or browser-normalized targets',()=>{
 for(const path of ['/books/a','/fatwas?q=%D8%AD%D9%83%D9%85','/search?page=2#results','/books/%D9%83%D8%AA%D8%A7%D8%A8'])assert.equal(safeReturnPath(path),path);
 for(const path of ['https://evil.invalid','//evil.invalid','/\\evil.invalid','/%5cevil.invalid','/%2f%2fevil.invalid','/a/../..//evil.invalid','/\nevil.invalid','/%00','/%E0%A4%A',null,[], ''])assert.equal(safeReturnPath(path),'/account');
});
test('login form and OAuth callback retain only validated local return paths',()=>{
 const page=read('apps/public/app/login/page.tsx'),actions=read('apps/public/app/auth-actions.ts'),callback=read('apps/public/app/auth/callback/route.ts');
 assert.equal(page.match(/name="next" value=\{next\}/g).length,2);
 assert.match(actions,/safeReturnPath\(form.get\('next'\)\)/);
 assert.match(callback,/siteUrl\(safeReturnPath\(/);
});
test('environment templates do not point a fresh installation at production and preflight rejects placeholders',()=>{
 const publicEnv=parseEnv(read('apps/public/.env.example')),adminEnv=parseEnv(read('apps/admin/.env.example'));
 assert.equal(publicEnv.NEXT_PUBLIC_SUPABASE_URL,adminEnv.NEXT_PUBLIC_SUPABASE_URL);
 assert.match(publicEnv.NEXT_PUBLIC_SUPABASE_URL,/your-project-ref/);
 assert.ok(validateReleaseEnvironment({publicEnv,adminEnv,processEnv:{}}).errors.some(x=>x.includes('placeholders')));
});
test('preflight never treats privileged Supabase keys as publishable',()=>{
 const publicEnv={NEXT_PUBLIC_SITE_URL:'https://imam-alathri.cc',NEXT_PUBLIC_SUPABASE_URL:'https://project.supabase.co',NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY:'sb_secret_example'};
 const adminEnv={...publicEnv,NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY:'eyJhbGciOiJIUzI1NiJ9.'+Buffer.from(JSON.stringify({role:'service_role'})).toString('base64url')+'.example'};
 const result=validateReleaseEnvironment({publicEnv,adminEnv,processEnv:{}});
 assert.ok(result.errors.some(x=>x.includes('secret key')));
 assert.ok(result.errors.some(x=>x.includes('privileged JWT')));
});

test('media usage links lead to the admin editor, never a public or external href',async()=>{
 const {mediaUsageHref}=await import('../apps/admin/lib/media-usage-link.mjs');
 const id='17a4c146-ffed-4826-96e2-65df9b7bad86';
 assert.equal(mediaUsageHref({reference_type:'ملف كتاب',reference_id:id,href:'/books/test'}),'/content/'+id);
 assert.equal(mediaUsageHref({reference_type:'صورة تصنيف',reference_id:id}),'/categories');
 assert.equal(mediaUsageHref({reference_type:'صورة الواجهة الرئيسية'}),'/operations');
 assert.equal(mediaUsageHref({reference_type:'غلاف سلسلة',reference_id:id}),'/series');
 assert.equal(mediaUsageHref({reference_type:'ملف كتاب',reference_id:'//example.invalid'}),null);
 assert.equal(mediaUsageHref({reference_type:'unknown',reference_id:id,href:'https://example.invalid'}),null);
});
test('admin login uses the existing local portrait rather than a cross-site runtime dependency',()=>{
 assert.match(read('apps/admin/app/auth.css'),/url\('\/sheikh-imam-home.webp'\)/);
 assert.deepEqual(readFileSync(new URL('../apps/admin/public/sheikh-imam-home.webp',import.meta.url)),readFileSync(new URL('../apps/public/public/sheikh-imam-home.webp',import.meta.url)));
});
test('guest redirect only matches explicit protected public route shapes',async()=>{
 const {isAccountRoute}=await import('../apps/public/lib/protected-route.mjs');
 for(const p of ['/library','/achievements','/notifications','/account'])assert.equal(isAccountRoute(p),true,p);
 for(const p of ['/books','/books/my-book','/series/my-series/2','/search','/lessons','/','/about','/login','/register','/ask-fatwa','/tasbeeh','/api/favorite','/some-unknown','/books/book/extra','/series/my-series/not-an-episode'])assert.equal(isAccountRoute(p),false,p);
});
test('homepage requests the singular article content kind rather than an invalid plural filter',()=>{
 assert.match(read('apps/public/lib/navigation.ts'),/key:'articles',kind:'article'/);
});
test('homepage section anchor and notification shortcut lead to existing destinations',()=>{
 assert.match(read('apps/public/app/page.tsx'),/id="sections"/);
 assert.match(read('apps/public/app/site-chrome.tsx'),/NotificationBell/);assert.match(read('apps/public/app/notification-bell.tsx'),/href="\/notifications"/);
 assert.doesNotMatch(read('apps/public/app/site-chrome.tsx'),/account#notifications/);
});
