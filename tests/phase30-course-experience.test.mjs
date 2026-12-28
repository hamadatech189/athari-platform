import test from 'node:test';import assert from 'node:assert/strict';import {readFileSync,existsSync} from 'node:fs';
const root=new URL('../',import.meta.url);const read=p=>readFileSync(new URL(p,root),'utf8');
test('new course pages implement approved free courses separate from legacy routes',()=>{
 for(const p of ['apps/public/app/courses/page.tsx','apps/public/app/courses/[slug]/page.tsx','apps/public/app/courses/[slug]/learn/page.tsx','apps/public/app/courses/course-actions.ts','apps/admin/app/(manage)/courses/page.tsx'])assert.equal(existsSync(new URL(p,root)),true,p);
 assert.equal(existsSync(new URL('apps/public/app/course-actions.ts',root)),false);
});
test('course administration calls new scoped APIs, not retired course actions',()=>{
 const a=read('apps/admin/app/(manage)/course-actions.ts');assert.match(a,/requirePermission\('courses\.manage'\)/);assert.match(a,/review_course_enrollment/);assert.match(a,/reorder_course_lessons/);
});
test('public and admin education links only point to functional courses',()=>{
 const nav=read('apps/public/lib/navigation.ts'),admin=read('apps/admin/app/(manage)/layout.tsx');assert.match(nav,/\/courses/);assert.match(admin,/\/courses/);assert.match(admin,/\/course-enrollments/);
});
test('scientific books, lessons and published fatwas remain available',()=>{
 const publicNav=read('apps/public/app/site-drawer.tsx')+read('apps/public/lib/navigation.ts');for(const route of ['/books','/lessons','/fatwas','/ask-fatwa'])assert.ok(publicNav.includes(route),route);
});
