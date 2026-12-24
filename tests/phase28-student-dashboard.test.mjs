import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync,existsSync} from 'node:fs';
const read=path=>readFileSync(new URL('../'+path,import.meta.url),'utf8');

test('student account dashboard reads only the authenticated learner own progress',()=>{
 const page=read('apps/public/app/account/page.tsx');
 assert.match(page,/c\.auth\.getUser\(\)/);
 for(const table of ['favorites','reading_progress','media_progress','course_lesson_progress','course_enrollments','assessment_attempts']){
  assert.match(page,new RegExp(`from\\('${table}'\\)`),table);
  assert.match(page,new RegExp(`eq\\('user_id',userId\\)`),`${table} user scope`);
 }
});

test('student dashboard derives achievement states from saved learning activity',()=>{
 const page=read('apps/public/app/account/page.tsx');
 assert.match(page,/favoriteCount>0/);
 assert.match(page,/completedLessons>0/);
 assert.match(page,/readingItems\.length>0/);
 assert.match(page,/mediaItems\.length>0/);
 assert.match(page,/achievements\.filter\(x=>x\.earned\)\.length/);
});

test('student dashboard keeps resume links restricted to published non-deleted archive content',()=>{
 const page=read('apps/public/app/account/page.tsx');
 assert.equal((page.match(/eq\('status','Published'\)/g)||[]).length,2);
 assert.equal((page.match(/is\('deleted_at',null\)/g)||[]).length,2);
 assert.match(page,/href\(item\)/);
 assert.match(page,/استكمال القراءة/);
});

test('existing profile editing, account notifications, library and logout remain available',()=>{
 const page=read('apps/public/app/account/page.tsx');
 for(const item of ['saveProfile','GeoFields','profileComplete','logout','/notifications','/library']) assert.ok(page.includes(item),item);
});

test('phase 05 uses existing learning tables and adds no schema migration',()=>{
 const page=read('apps/public/app/account/page.tsx');
 for(const item of ['favorites','reading_progress','media_progress','course_lesson_progress','course_enrollments','assessment_attempts']) assert.ok(page.includes(item));
 assert.equal(existsSync(new URL('../supabase/migrations/20261217000300_student_experience.sql',import.meta.url)),false);
});
