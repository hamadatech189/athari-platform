import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync,existsSync} from 'node:fs';
const read=path=>readFileSync(new URL('../'+path,import.meta.url),'utf8');

test('motivation indicators are based on completed lessons, passed assessments and issued certificates',()=>{
 const page=read('apps/public/app/account/page.tsx');
 assert.match(page,/course_certificates/);
 assert.match(page,/passedAttempts/);
 assert.match(page,/completedLessons/);
 assert.match(page,/certificateCount/);
 assert.match(page,/studentLevel/);
});

test('achievement badges require actual recorded learner activity',()=>{
 const page=read('apps/public/app/account/page.tsx');
 for(const predicate of ['favoriteCount>0','completedLessons>0','readingItems.length>0','mediaItems.length>0','passedAttempts>0','certificateCount>0']) assert.ok(page.includes(predicate),predicate);
});

test('certificate count and passing result link to existing certificate and assessment features',()=>{
 const page=read('apps/public/app/account/page.tsx');
 assert.match(page,/href="\/certificates"/);
 assert.match(page,/href="\/assessments"/);
 assert.match(page,/شهاداتي/);
});

test('all motivation queries are scoped to the signed-in user',()=>{
 const page=read('apps/public/app/account/page.tsx');
 for(const table of ['course_certificates','assessment_attempts','course_lesson_progress']) {
  const i=page.indexOf(`from('${table}')`);
  assert.ok(i>=0,table);
  assert.ok(page.slice(i,i+250).includes("eq('user_id',userId)"),`${table} scope`);
 }
});

test('phase 06 does not invent leaderboard or streak data or add a premature SQL migration',()=>{
 const page=read('apps/public/app/account/page.tsx');
 assert.doesNotMatch(page,/leaderboard|daily_streak|weekly_challenge/i);
 assert.equal(existsSync(new URL('../supabase/migrations/20261217000400_gamification.sql',import.meta.url)),false);
});
