import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync,readdirSync} from 'node:fs';
const read=path=>readFileSync(new URL('../'+path,import.meta.url),'utf8');

test('final rewards migration is additive and creates an idempotent ledger',()=>{
 const sql=read('supabase/migrations/20261220000100_student_rewards_ledger.sql');
 assert.match(sql,/create table if not exists public\.student_reward_ledger/);
 assert.match(sql,/unique \(user_id, event_type, source_id\)/);
 assert.match(sql,/on conflict \(user_id,event_type,source_id\) do nothing/);
 assert.doesNotMatch(sql,/\bdrop table\b|\btruncate\b|\bdelete from\b/i);
});

test('reward ledger grants authenticated users read-only access to their own rows',()=>{
 const sql=read('supabase/migrations/20261220000100_student_rewards_ledger.sql');
 assert.match(sql,/enable row level security/);
 assert.match(sql,/revoke all on public\.student_reward_ledger from public, anon, authenticated/);
 assert.match(sql,/grant select on public\.student_reward_ledger to authenticated/);
 assert.match(sql,/using \(user_id = \(select auth\.uid\(\)\)\)/);
});

test('only trusted database triggers award fixed points for verified source records',()=>{
 const sql=read('supabase/migrations/20261220000100_student_rewards_ledger.sql');
 for(const trigger of ['reward_lesson_completion','reward_assessment_pass','reward_favorite_added','reward_certificate_issued']) assert.ok(sql.includes(trigger),trigger);
 for(const event of ["'lesson_completed',new.lesson_id,5","'assessment_passed',new.id,10","'favorite_added',new.content_id,2","'certificate_issued',new.id,20"]) assert.ok(sql.includes(event),event);
 assert.match(sql,/security definer\s+set search_path = ''/);
 assert.match(sql,/revoke all on function athari_private\.add_student_reward/);
});

test('acceptance SQL checks the reward table, RLS and all four triggers',()=>{
 const sql=read('supabase/checks/phase14_rewards_acceptance.sql');
 assert.match(sql,/PHASE_14_REWARDS_CHECKS_PASSED/);
 for(const name of ['student_reward_ledger','reward_lesson_completion','reward_assessment_pass','reward_favorite_added','reward_certificate_issued']) assert.ok(sql.includes(name),name);
});

test('migration numbering is unique and the final migration follows the existing project migrations',()=>{
 const files=readdirSync(new URL('../supabase/migrations/',import.meta.url)).filter(x=>x.endsWith('.sql'));
 assert.equal(files.filter(x=>x.startsWith('20261220000100_')).length,1);
 assert.ok(files.some(x=>x.startsWith('20261217000200_')));
});
