import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const read=p=>readFileSync(new URL('../'+p,import.meta.url),'utf8');
test('assessment attempt limit is serialized per user and assessment',()=>{
 const sql=read('supabase/migrations/20261216000800_assessment_integrity.sql');
 assert.match(sql,/pg_advisory_xact_lock/);
 assert.match(sql,/max_attempts/);
 assert.match(sql,/status='Published'/);
});
test('student cannot bypass answer and attempt RPCs with direct writes',()=>{
 const sql=read('supabase/migrations/20261216000800_assessment_integrity.sql');
 assert.match(sql,/revoke insert,update,delete on public\.assessment_attempts from authenticated/i);
 assert.match(sql,/revoke insert,update,delete on public\.assessment_answers from authenticated/i);
 assert.match(sql,/save_assessment_answer/);
});
test('assessment timer is checked on save and submit, and expired attempts are persisted',()=>{
 const sql=read('supabase/migrations/20261216000800_assessment_integrity.sql');
 assert.ok((sql.match(/duration_minutes is not null/g)||[]).length>=2);
 assert.match(sql,/status='expired',submitted_at=now\(\)/);
});
test('grading only accepts submitted short-answer attempts and validates awarded points',()=>{
 const sql=read('supabase/migrations/20261216000800_assessment_integrity.sql');
 assert.match(sql,/at\.status='submitted'/);
 assert.match(sql,/p_points>q\.points/);
 assert.match(sql,/admin_has_permission\('assessments\.manage'\)/);
});
