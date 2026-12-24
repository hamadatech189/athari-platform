import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const read=p=>readFileSync(new URL('../'+p,import.meta.url),'utf8');
test('member directory is permission gated and reads real accounts',()=>{
 const src=read('apps/admin/app/(manage)/platform-users.tsx');
 assert.match(src,/requirePermission\('users\.view'\)/);
 assert.match(src,/admin_user_accounts/);
 assert.match(src,/pageSize=40/);
 assert.match(src,/q\?rows\.filter/);
});
test('member directory has no dependence on decommissioned courses',()=>{
 const src=read('apps/admin/app/(manage)/platform-users.tsx');
 assert.doesNotMatch(src,/course_enrollments|course_lesson_progress|assessment_attempts/);
 assert.match(src,/last_sign_in_at/);
 assert.match(src,/role_name/);
});
