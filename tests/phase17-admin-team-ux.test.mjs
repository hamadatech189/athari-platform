import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const read=p=>readFileSync(new URL('../'+p,import.meta.url),'utf8');
test('only the owner can provision and assign staff roles',()=>{
 const page=read('apps/admin/app/(manage)/[section]/page.tsx');
 const actions=read('apps/admin/app/(manage)/staff-actions.ts');
 const edge=read('supabase/functions/staff-management/index.ts');
 assert.match(page,/const isOwner=role==='OWNER'/);
 assert.match(page,/\{isOwner&&<section/);
 assert.match(page,/action=\{createStaffAccount\}/);
 assert.match(actions,/requireOwner\(\)/);
 assert.match(actions,/functions\.invoke\('staff-management'/);
 assert.match(edge,/assignment\.role!=='OWNER'/);
 assert.match(edge,/role\.slug==='owner'/);
 assert.match(edge,/admin\.auth\.admin\.createUser/);
});
test('direct staff sign-in does not require invitation links or emails',()=>{
 const login=read('apps/admin/app/auth-actions.ts');
 const edge=read('supabase/functions/staff-management/index.ts');
 assert.match(login,/staffAuthEmail/);
 assert.match(login,/signInWithPassword/);
 assert.match(edge,/email_confirm:true/);
 assert.doesNotMatch(edge,/inviteUserByEmail|admin_create_invitation/);
});
test('new staff must rotate password after verified MFA and protected server checks',()=>{
 const access=read('apps/admin/lib/access.ts');
 const change=read('apps/admin/app/change-password/actions.ts');
 const edge=read('supabase/functions/staff-management/index.ts');
 assert.match(access,/must_change_password/);
 assert.match(access,/aal2/);
 assert.match(change,/functions\.invoke\('staff-management'/);
 assert.match(edge,/admin\.auth\.admin\.updateUserById\(user\.id,\{password\}\)/);
 assert.match(edge,/must_change_password:false/);
 assert.match(edge,/verifiedAal\(jwt,user\.id\)/);
});
