import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const read=p=>readFileSync(new URL('../'+p,import.meta.url),'utf8');
test('direct staff passwords are handled by Auth and never stored in a table',()=>{
 const action=read('apps/admin/app/(manage)/staff-actions.ts');
 const sql=read('supabase/migrations/20261224000100_owner_staff_credentials.sql');
 assert.match(action,/admin\.auth\.admin\.createUser/);
 assert.match(action,/requireOwner\(\)/);
 assert.match(action,/password:z\.string\(\)\.min\(12\)/);
 assert.doesNotMatch(sql,/password\s+(text|varchar)|password_hash\s+(text|varchar)/i);
 assert.match(sql,/must_change_password boolean/);
 assert.match(sql,/enable row level security/);
});
test('first-login password change requires aal2 and clears flag on server',()=>{
 const page=read('apps/admin/app/change-password/page.tsx');
 const actions=read('apps/admin/app/change-password/actions.ts');
 assert.match(page,/aal2/);
 assert.match(actions,/auth\.updateUser\(\{password\}\)/);
 assert.match(actions,/must_change_password:false/);
});
test('admin reports and public fatwa inbox rely on protected schema',()=>{
 const sql=read('supabase/migrations/20261224000200_scientific_platform_reports.sql');
 const reports=read('apps/admin/app/(manage)/platform-reports.tsx');
 const fatwa=read('apps/public/app/fatwa-actions.ts');
 assert.match(sql,/security definer/);
 assert.match(sql,/revoke all on function/);
 assert.match(reports,/admin_platform_summary/);
 assert.match(fatwa,/fatwa_submissions/);
});
