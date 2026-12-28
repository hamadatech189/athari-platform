import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync,existsSync} from 'node:fs';
const root=new URL('../',import.meta.url);
const read=p=>readFileSync(new URL(p,root),'utf8');
test('legacy courses and certificates are absent from visitor app',()=>{
 for(const p of ['apps/public/app/courses/page.tsx','apps/public/app/courses/[slug]/page.tsx','apps/public/app/certificates/page.tsx','apps/public/app/course-actions.ts']) assert.equal(existsSync(new URL(p,root)),false,p);
});
test('course-specific admin forms and mutations are removed',()=>{
 assert.equal(existsSync(new URL('apps/admin/app/(manage)/courses/page.tsx',root)),false);
 const actions=read('apps/admin/app/(manage)/module-actions.ts');
 assert.doesNotMatch(actions,/saveCourse\(|saveCourseLesson\(|course_enrollments|course_lessons/);
});
test('public and admin navigation avoid decommissioned education routes',()=>{
 const publicNav=read('apps/public/app/sidebar-shell.tsx');
 const adminNav=read('apps/admin/app/(manage)/layout.tsx');
 for(const url of ['/courses','/certificates','/assessments']) assert.ok(!publicNav.includes(url),url);
 for(const url of ['/courses','/assessments','/grading']) assert.ok(!adminNav.includes(url),url);
});
test('scientific books, lessons and published fatwas remain available',()=>{
 const publicNav=read('apps/public/app/site-drawer.tsx')+read('apps/public/lib/navigation.ts');
 for(const route of ['/books','/audio','/video','/fatwas','/ask-fatwa']) assert.ok(publicNav.includes(route),route);
});
