import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync,existsSync} from 'node:fs';
const read=p=>readFileSync(new URL('../'+p,import.meta.url),'utf8');
test('member account reads authenticated scientific progress only',()=>{
 const page=read('apps/public/app/account/page.tsx');
 assert.match(page,/c\.auth\.getUser\(\)/);
 for(const table of ['favorites','reading_progress','media_progress']){
  assert.ok(page.includes("from('"+table+"')"),table);
  assert.match(page,/\.eq\('user_id',userId\)/);
 }
 assert.doesNotMatch(page,/course_enrollments|course_certificates|assessment_attempts/);
});
test('student dashboard keeps real reading and listening milestones',()=>{
 const page=read('apps/public/app/account/page.tsx');
 for(const marker of ['favoriteCount>0','readingItems.length>0','mediaItems.length>0','achievements.filter(x=>x.earned).length']) assert.ok(page.includes(marker),marker);
});
test('resume links show only published and non-deleted content',()=>{
 const page=read('apps/public/app/account/page.tsx');
 assert.equal((page.match(/eq\('status','Published'\)/g)||[]).length,2);
 assert.equal((page.match(/is\('deleted_at',null\)/g)||[]).length,2);
 assert.match(page,/href\(item\)/);
});
test('profile, notifications, personal library and logout remain while courses return',()=>{
 const page=read('apps/public/app/account/page.tsx');
 for(const item of ['saveProfile','GeoFields','profileComplete','logout','/notifications','/library']) assert.ok(page.includes(item),item);
 assert.equal(existsSync(new URL('../apps/public/app/courses/page.tsx',import.meta.url)),true);assert.match(page,/\/account\/courses/);assert.equal(existsSync(new URL('../apps/public/app/certificates/page.tsx',import.meta.url)),false);
});
