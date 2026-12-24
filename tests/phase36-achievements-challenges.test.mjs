import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const read=p=>readFileSync(new URL('../'+p,import.meta.url),'utf8');
test('achievement page authenticates user and reads own scientific activity',()=>{
 const page=read('apps/public/app/achievements/page.tsx');
 assert.match(page,/auth\.getUser/);
 assert.match(page,/redirect\('\/login/);
 for(const table of ['favorites','reading_progress','media_progress']) assert.ok(page.includes("from('"+table+"')"),table);
 assert.match(page,/eq\('user_id',user\.id\)/);
});
test('weekly goals depend on real activity and bounded preferences',()=>{
 const page=read('apps/public/app/achievements/page.tsx');
 for(const term of ['const start=since()','weeklyReading','weeklyListening','weeklySaved','weekly_reading','weekly_listening','weekly_library','Math.min(100']) assert.ok(page.includes(term),term);
 assert.doesNotMatch(page,/course_lesson_progress|assessment_attempts|course_certificates/);
});
test('owner-only science goals are configurable without replacing unrelated settings',()=>{
 const actions=read('apps/admin/app/(manage)/operations/actions.ts');
 const page=read('apps/admin/app/(manage)/rewards-settings/page.tsx');
 for(const term of ['saveRewardsSettings','requireOwner','weekly_reading','weekly_listening','weekly_library','{...old,...parsed.data}']) assert.ok(actions.includes(term),term);
 assert.match(page,/requireOwner/);
 assert.match(page,/هدف القراءة الأسبوعي/);
 assert.match(page,/هدف الاستماع الأسبوعي/);
});
test('achievement page remains responsive and linked from account',()=>{
 const account=read('apps/public/app/account/page.tsx');
 const css=read('apps/public/app/globals.css');
 assert.match(account,/href="\/achievements"/);
 assert.match(css,/ath-challenge-grid/);
 assert.match(css,/ath-achievement-grid/);
});
