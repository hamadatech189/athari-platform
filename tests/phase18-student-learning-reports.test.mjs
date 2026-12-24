import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const read=p=>readFileSync(new URL('../'+p,import.meta.url),'utf8');
test('student learning report is permission-gated and paginated',()=>{
 const sql=read('supabase/migrations/20261216000900_student_learning_reports.sql');
 assert.match(sql,/admin_has_permission\('users\.view'\)/);
 assert.match(sql,/greatest\(1,least\(coalesce\(p_limit,50\),100\)\)/);
 assert.match(sql,/greatest\(0,coalesce\(p_offset,0\)\)/);
});
test('student report aggregates course progress and graded assessment outcomes',()=>{
 const sql=read('supabase/migrations/20261216000900_student_learning_reports.sql');
 assert.match(sql,/course_enrollments/);
 assert.match(sql,/course_lesson_progress/);
 assert.match(sql,/assessment_attempts/);
 assert.match(sql,/not exists\(select 1 from public\.user_roles ur where ur\.user_id=u\.id\)/);
 assert.match(sql,/status='graded'/);
});
test('student drill-down RPCs return course progress and assessment history only to authorized staff',()=>{
 const sql=read('supabase/migrations/20261216000900_student_learning_reports.sql');
 assert.match(sql,/admin_student_course_detail/);
 assert.match(sql,/admin_student_assessment_detail/);
 assert.equal((sql.match(/admin_has_permission\('users\.view'\)/g)||[]).length,3);
});
test('admin student page supports search, pagination, course progress and assessment history',()=>{
 const page=read('apps/admin/app/(manage)/[section]/page.tsx');
 const start=page.indexOf('async function UsersPage');
 const end=page.indexOf('async function AdministratorsPage',start);
 const block=page.slice(start,end);
 for(const feature of ['admin_student_learning_report','p_query','p_limit','p_offset','admin_student_course_detail','admin_student_assessment_detail','نسبة الإنجاز','سجل الامتحانات والاختبارات']) assert.ok(block.includes(feature),feature);
});
