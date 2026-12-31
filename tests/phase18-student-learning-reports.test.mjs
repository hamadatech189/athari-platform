import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const read=p=>readFileSync(new URL('../'+p,import.meta.url),'utf8');
test('member directory is permission gated and reads real accounts',()=>{
 const src=read('apps/admin/app/(manage)/platform-users.tsx');
 assert.match(src,/requirePermission\('users\.view'\)/);
 assert.match(src,/admin_user_directory/);
 const sql=read('supabase/maintenance/20261231_integrated_account_security.sql');
 assert.match(sql,/admin_has_permission\('users\.view'\)/);
 assert.match(sql,/from auth\.users u/);
 assert.match(src,/pageSize=40/);
 assert.match(src,/p_query:q,p_page:page,p_size:pageSize/);
 assert.match(sql,/offset case when p_user is null/);
 assert.match(sql,/least\(100,coalesce\(p_size,40\)\)/);
});
test('member directory has no dependence on decommissioned courses',()=>{
 const src=read('apps/admin/app/(manage)/platform-users.tsx');
 assert.doesNotMatch(src,/course_enrollments|course_lesson_progress|assessment_attempts/);
 assert.match(src,/last_sign_in_at/);
 assert.match(src,/role_name/);
});
