import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const read=p=>readFileSync(new URL('../'+p,import.meta.url),'utf8');
test('only the owner can provision and assign staff roles',()=>{
 const page=read('apps/admin/app/(manage)/[section]/page.tsx');
 const actions=read('apps/admin/app/(manage)/staff-actions.ts');
 assert.match(page,/const isOwner=role==='OWNER'/);
 assert.match(page,/\{isOwner&&<section/);
 assert.match(page,/action=\{createStaffAccount\}/);
 assert.match(actions,/requireOwner\(\)/);
 assert.match(actions,/role\.slug==='owner'/);
 assert.match(actions,/admin\.auth\.admin\.createUser/);
});
test('direct staff sign-in does not require invitation links or sending emails',()=>{
 const login=read('apps/admin/app/auth-actions.ts');
 const actions=read('apps/admin/app/(manage)/staff-actions.ts');
 assert.match(login,/staffAuthEmail/);
 assert.match(login,/signInWithPassword/);
 assert.match(actions,/email_confirm:true/);
 assert.doesNotMatch(actions,/inviteUserByEmail|admin_create_invitation/);
});
test('new staff must rotate password after MFA and roles are guarded',()=>{
 const access=read('apps/admin/lib/access.ts');
 const change=read('apps/admin/app/change-password/actions.ts');
 assert.match(access,/must_change_password/);
 assert.match(access,/aal2/);
 assert.match(change,/auth\.updateUser\(\{password\}\)/);
 assert.match(change,/must_change_password:false/);
 assert.match(change,/staffService/);
});
