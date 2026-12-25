import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const read=p=>readFileSync(new URL('../'+p,import.meta.url),'utf8');
test('direct staff provisioning is restricted to owner+MFA inside Supabase',()=>{
 const action=read('apps/admin/app/(manage)/staff-actions.ts');
 const edge=read('supabase/functions/staff-management/index.ts');
 const sql=read('supabase/migrations/20261224000100_owner_staff_credentials.sql');
 assert.match(action,/requireOwner\(\)/);
 assert.match(action,/password:z\.string\(\)\.min\(12\)/);
 assert.match(action,/functions\.invoke\('staff-management'/);
 assert.match(edge,/getUser\(jwt\)/);
 assert.match(edge,/verifiedAal\(jwt,user\.id\)/);
 assert.match(edge,/assignment\.role!=='OWNER'/);
 assert.match(edge,/admin\.auth\.admin\.createUser/);
 assert.doesNotMatch(sql,/password\s+(text|varchar)|password_hash\s+(text|varchar)/i);
 assert.match(sql,/must_change_password boolean/);
 assert.match(sql,/enable row level security/);
});
test('first-login password rotation verifies MFA and runs inside Edge Function',()=>{
 const page=read('apps/admin/app/change-password/page.tsx');
 const action=read('apps/admin/app/change-password/actions.ts');
 const edge=read('supabase/functions/staff-management/index.ts');
 assert.match(page,/aal2/);
 assert.match(action,/functions\.invoke\('staff-management'/);
 assert.match(edge,/updateUserById\(user\.id,\{password\}\)/);
 assert.match(edge,/must_change_password:false/);
});
test('staff management does not require Supabase service keys inside Next.js',()=>{
 const staff=read('apps/admin/lib/staff-service.ts');
 assert.doesNotMatch(staff,/process\.env\.SUPABASE_SERVICE_ROLE_KEY/);
 const action=read('apps/admin/app/(manage)/staff-actions.ts');
 assert.doesNotMatch(action,/staffService|SUPABASE_SERVICE_ROLE_KEY/);
});
test('protected non-course reports and fatwa collection remain present',()=>{
 const sql=read('supabase/migrations/20261224000200_scientific_platform_reports.sql');
 const reports=read('apps/admin/app/(manage)/platform-reports.tsx');
 const fatwa=read('apps/public/app/fatwa-actions.ts');
 assert.match(sql,/security definer/);
 assert.match(sql,/revoke all on function/);
 assert.match(reports,/admin_platform_summary/);
 assert.match(fatwa,/fatwa_submissions/);
});
