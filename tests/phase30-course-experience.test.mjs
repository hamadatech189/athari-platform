import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync,existsSync} from 'node:fs';
const read=path=>readFileSync(new URL('../'+path,import.meta.url),'utf8');

test('course catalog supports bounded search and known level filters without changing publication rules',()=>{
 const page=read('apps/public/app/courses/page.tsx');
 assert.match(page,/searchParams/);
 assert.match(page,/slice\(0, 100\)/);
 assert.match(page,/beginner.*intermediate.*advanced.*all/);
 assert.match(page,/eq\('status', 'Published'\)/);
 assert.match(page,/is\('deleted_at', null\)/);
 assert.match(page,/filteredCourses\.map/);
});

test('course catalog offers responsive discovery controls and useful empty search state',()=>{
 const page=read('apps/public/app/courses/page.tsx');
 assert.match(page,/ath-course-intro/);
 assert.match(page,/ath-course-filters/);
 assert.match(page,/name="q"/);
 assert.match(page,/name="level"/);
 assert.match(page,/مسح الفلاتر/);
 assert.match(page,/لا توجد دورات تطابق البحث الحالي/);
 const css=read('apps/public/app/globals.css');
 assert.match(css,/@media\(max-width:760px\)/);
 assert.match(css,/prefers-reduced-motion:reduce/);
});

test('course detail calculates per-unit completion from the learner own completed lesson set',()=>{
 const page=read('apps/public/app/courses/[slug]/page.tsx');
 assert.match(page,/const completed = new Set/);
 assert.match(page,/sectionDone = sectionLessons\.filter/);
 assert.match(page,/sectionPercent = sectionLessons\.length/);
 assert.match(page,/role="progressbar"/);
 assert.match(page,/aria-valuenow={sectionPercent}/);
});

test('course enrollment, lesson access, assessment and certificate flows remain present',()=>{
 const page=read('apps/public/app/courses/[slug]/page.tsx');
 for(const feature of ['enrollCourse','markLessonComplete','requestCertificate','submitCourseEvaluation','finalExam','course-player','is_preview']) assert.ok(page.includes(feature),feature);
});

test('phase 07 uses existing course data and adds no migration',()=>{
 const page=read('apps/public/app/courses/page.tsx');
 assert.match(page,/course_lesson_progress/);
 assert.match(page,/course_enrollments/);
 assert.equal(existsSync(new URL('../supabase/migrations/20261217000500_course_discovery.sql',import.meta.url)),false);
});
