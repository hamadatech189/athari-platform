import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const read=p=>readFileSync(new URL('../'+p,import.meta.url),'utf8');
test('header, drawer, homepage shortcuts and footer use the five heritage and two education sections',()=>{
 const nav=read('apps/public/lib/navigation.ts');
 const main=nav.split('export const HOME_CONTENT_GROUPS')[0];
 assert.deepEqual([...main.matchAll(/href:'([^']+)',label:'([^']+)'/g)].map(m=>m.slice(1)),[
  ['/about','التعريف بالشيخ'],['/books','الكتب والمؤلفات'],['/lessons','الدروس العلمية'],['/clips','المقاطع والفوائد'],['/fatwas','الفتاوى الشرعية'],['/courses','الدورات'],['/exams','الاختبارات']
 ]);
 for(const file of ['site-chrome','site-drawer','page'])assert.match(read('apps/public/app/'+file+'.tsx'),/PUBLIC_MAIN_LINKS/);
 assert.doesNotMatch(read('apps/public/app/site-drawer.tsx'),/GROUPS|\/tasbeeh|\/live/);
 assert.match(nav,/\/lessons':\['\/audio','\/video','\/series','\/transcripts'\]/);
});
test('public login keeps standard accessible controls, safe next path and only configured providers',()=>{
 const login=read('apps/public/app/login/page.tsx'),frame=read('apps/public/app/auth-frame.tsx');
 for(const token of ['autoComplete="username"','PasswordField','AuthSubmitButton','name="remember"','safeReturnPath','/forgot-password','/register'])assert.ok(login.includes(token),token);
 assert.match(login,/providers.google&&<button/);
 assert.match(login,/providers.facebook&&<button/);
 assert.doesNotMatch(login,/disabled=\{!providers/);
 assert.match(frame,/auth-compact-card/);assert.doesNotMatch(frame,/auth-portrait/);
 assert.match(read('apps/public/app/auth.css'),/button\.auth-oauth-btn\{background:var\(--surface-alt\)!important;color:var\(--text\)!important/);
 assert.match(read('apps/public/app/auth-actions.ts'),/signInWithPassword/);
});
test('admin login keeps original authentication flow in compact form and no visual obstruction',()=>{
 const frame=read('apps/admin/app/auth-frame.tsx'),login=read('apps/admin/app/sign-in/page.tsx');
 assert.match(frame,/admin-auth-compact-card/);assert.doesNotMatch(frame,/admin-auth-portrait/);
 assert.match(login,/AdminSubmitButton/);assert.match(login,/PasswordField/);
 assert.match(read('apps/admin/app/auth-actions.ts'),/signInWithPassword/);
 assert.match(read('apps/admin/app/auth-actions.ts'),/challengeAndVerify/);
});
