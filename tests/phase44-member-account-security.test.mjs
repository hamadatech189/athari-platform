import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {strongPassword} from '../apps/public/lib/password-policy.mjs';
const read=p=>readFileSync(new URL('../'+p,import.meta.url),'utf8');
test('password policy enforces length and varied characters including Arabic',()=>{
 for(const pw of ['Abcdefghij123','كلمةسرطويلة123'])assert.equal(strongPassword(pw),true,pw);
 for(const pw of ['abcdefghijkl','111111111111','Ab1','ع'.repeat(50)+'1'])assert.equal(strongPassword(pw),false,pw);
});
test('registration policy is enforced inside Auth and staff marker is only trusted app metadata',()=>{
 const sql=read('supabase/maintenance/20261228_phase4_member_accounts.sql');
 assert.match(sql,/before insert on auth\.users/);assert.match(sql,/raw_app_meta_data->>'athari_staff_provisioned'/);assert.match(sql,/Social registration is closed/);
 assert.match(read('supabase/functions/staff-management/index.ts'),/app_metadata:\{athari_staff_provisioned:true\}/);
});
test('consent and private profile photos are protected by user-scoped policies',()=>{
 const sql=read('supabase/maintenance/20261228_phase4_member_accounts.sql');
 assert.match(sql,/privacy_required boolean not null default false/);assert.match(sql,/where id=\(select auth.uid\(\)\)/);assert.match(sql,/'athari-avatars',false,2097152/);
 assert.match(sql,/name=\(select auth.uid\(\)\)::text\|\|'\/avatar'/);
 assert.match(read('apps/public/lib/require-account.ts'),/needsPrivacy/);
});
test('actual Auth provider flags determine button availability; reset revokes refresh sessions',()=>{
 const s=read('apps/public/app/auth-actions.ts');assert.match(s,/authProviderSettings/);assert.match(s,/scope:'global'/);assert.match(s,/confirm_password:fresh/);
 assert.match(read('apps/public/lib/auth-provider-settings.ts'),/\/auth\/v1\/settings/);
});
