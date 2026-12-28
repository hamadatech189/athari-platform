import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const read=p=>readFileSync(new URL('../'+p,import.meta.url),'utf8');
test('member milestones derive from saved, reading and listening activity',()=>{
 const page=read('apps/public/app/account/page.tsx');
 for(const marker of ['favoriteCount','readingItems.length','mediaItems.length','studentLevel']) assert.ok(page.includes(marker),marker);
 assert.doesNotMatch(page,/course_certificates|completedLessons|passedAttempts/);
});
test('all progress queries are scoped to authenticated account',()=>{
 const page=read('apps/public/app/account/page.tsx');
 for(const table of ['favorites','reading_progress','media_progress']){
  const start=page.indexOf("from('"+table+"')");
  assert.ok(start>=0,table);
  assert.ok(page.slice(start,start+210).includes("eq('user_id',userId)"),table);
 }
});
test('member navigation includes functional approved courses',()=>{
 const page=read('apps/public/app/account/page.tsx');
 assert.match(page,/href="\/achievements"/);
 assert.match(page,/href="\/account\/courses"/);
 for(const route of ['/account/certificates','/account/assessments']) assert.ok(page.includes(route),route);
});
