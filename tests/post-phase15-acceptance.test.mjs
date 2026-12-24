import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const read=p=>readFileSync(new URL('../'+p,import.meta.url),'utf8');
test('post-Phase-15 database acceptance check is read-only and covers key modules',()=>{
 const sql=read('supabase/checks/post_phase15_additions_acceptance.sql');
 assert.match(sql,/POST_PHASE15_ADDITIONS_CHECKS_PASSED/);
 assert.match(sql,/fatwa_submissions/);assert.match(sql,/course_enrollments/);
 assert.match(sql,/push_subscriptions/);assert.match(sql,/geo_admin_areas/);
 assert.match(sql,/pg_policies/);
 assert.doesNotMatch(sql,/\b(insert into|update public\.|delete from|drop table|truncate)\b/i);
});
