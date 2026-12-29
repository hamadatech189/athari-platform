import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const read=p=>readFileSync(new URL('../'+p,import.meta.url),'utf8');
test('owner-configured light colors no longer override dark theme tokens',()=>{
 const layout=read('apps/public/app/layout.tsx');
 const css=read('apps/public/app/globals.css');
 assert.match(layout,/lightThemeStyles/);
 assert.match(read('packages/shared/src/theme.mjs'),/--site-light-primary/);
 assert.doesNotMatch(layout,/'--primary':theme.primary/);
 assert.match(css,/:root:not\(\[data-theme='dark'\]\)/);
 assert.match(css,/html\[data-theme='dark'\] body/);
});
test('scholar introduction is always visible and public login does not advertise courses',()=>{
 const home=read('apps/public/app/page.tsx');
 const login=read('apps/public/app/login/page.tsx');
 const frame=read('apps/public/app/auth-frame.tsx');
 assert.match(home,/home-scholar-photo/);
 assert.match(home,/home-scholar-links/);
 assert.doesNotMatch(login,/دوراتك|اختباراتك/);
 assert.doesNotMatch(frame,/دورات ومسارات تعليمية/);
});
test('motion respects reduced-motion and admin login has a compact form-first panel',()=>{
 const motion=read('apps/public/app/motion.tsx');
 const css=read('apps/public/app/globals.css');
 const admin=read('apps/admin/app/auth-frame.tsx');
 assert.match(motion,/IntersectionObserver/);
 assert.match(motion,/prefers-reduced-motion: reduce/);
 assert.match(css,/@media\(prefers-reduced-motion:reduce\)/);
 assert.match(admin,/admin-auth-compact-card/);assert.doesNotMatch(admin,/admin-auth-portrait/);
 assert.match(admin,/admin-auth-form-panel/);
});
