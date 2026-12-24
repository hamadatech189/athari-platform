import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const read=path=>readFileSync(new URL('../'+path,import.meta.url),'utf8');

test('achievement page requires a signed-in student and reads only their own progress',()=>{
 const page=read('apps/public/app/achievements/page.tsx');
 assert.match(page,/auth\.getUser/);
 assert.match(page,/redirect\('\/login/);
 for(const table of ['course_lesson_progress','assessment_attempts','favorites','course_certificates']) assert.ok(page.includes(`from('${table}')`),table);
 assert.match(page,/eq\('user_id',user\.id\)/);
});

test('weekly challenges use actual recent activity and bounded configurable goals',()=>{
 const page=read('apps/public/app/achievements/page.tsx');
 assert.match(page,/const start=since\(\)/);
 assert.match(page,/weeklyLessons/);
 assert.match(page,/weeklyTests/);
 assert.match(page,/weeklySaved/);
 assert.match(page,/weekly_lessons/);
 assert.match(page,/weekly_assessments/);
 assert.match(page,/weekly_library/);
 assert.match(page,/Math\.min\(100/);
});

test('achievements are derived from real completed milestones without fabricated points',()=>{
 const page=read('apps/public/app/achievements/page.tsx');
 for(const marker of ['favCount','lessonCount','passed','certCount']) assert.ok(page.includes(marker),marker);
 assert.match(page,/لا تُمنح نقاط أو مكافآت تلقائية/);
 assert.doesNotMatch(page,/leaderboard|ranked/i);
});

test('owner-only rewards settings validate targets and preserve prior site settings values',()=>{
 const action=read('apps/admin/app/(manage)/operations/actions.ts');
 const page=read('apps/admin/app/(manage)/rewards-settings/page.tsx');
 assert.match(action,/saveRewardsSettings/);
 assert.match(action,/requireOwner/);
 assert.match(action,/weekly_lessons:z\.number\(\)\.int\(\)\.min\(1\)\.max\(50\)/);
 assert.match(action,/weekly_assessments:z\.number\(\)\.int\(\)\.min\(1\)\.max\(30\)/);
 assert.match(action,/weekly_library:z\.number\(\)\.int\(\)\.min\(1\)\.max\(30\)/);
 assert.match(action,/rewards_settings/);
 assert.ok(action.includes('{...old,...parsed.data}'));
 assert.match(page,/requireOwner/);
});

test('student account links to achievements and responsive styling is present',()=>{
 const account=read('apps/public/app/account/page.tsx');
 assert.match(account,/href="\/achievements"/);
 const nav=read('apps/admin/app/(manage)/layout.tsx');
 assert.match(nav,/rewards-settings/);
 const css=read('apps/public/app/globals.css');
 assert.match(css,/ath-challenge-grid/);
 assert.match(css,/ath-achievement-grid/);
 assert.match(css,/@media\(max-width:650px\)/);
});
