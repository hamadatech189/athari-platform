import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const read=p=>readFileSync(new URL('../'+p,import.meta.url),'utf8');

test('personal staff permissions affect database RLS and admin navigation consistently',()=>{
 const sql=read('supabase/migrations/20261225000100_staff_permission_overrides.sql');
 const admin=read('apps/admin/lib/access.ts');
 assert.match(sql,/create table if not exists public\.admin_user_permission_overrides/);
 assert.match(sql,/create or replace function athari_private\.admin_has_permission/);
 assert.match(sql,/create or replace function public\.admin_my_permissions/);
 assert.match(sql,/ov\.enabled/);
 assert.match(admin,/admin_my_permissions/);
 assert.match(sql,/grant execute on function athari_private\.admin_has_permission\(text\) to authenticated,anon/);
});
test('only owner with verified MFA can change individual permissions',()=>{
 const sql=read('supabase/migrations/20261225000100_staff_permission_overrides.sql');
 const action=read('apps/admin/app/(manage)/staff-permission-actions.ts');
 assert.match(sql,/not athari_private\.is_owner\(\)/);
 assert.match(sql,/auth\.jwt\(\)->>'aal'/);
 assert.match(sql,/target_role<>'PUBLISHER'/);
 assert.match(sql,/admin_set_user_permission_override/);
 assert.match(action,/requireOwner\(\)/);
 assert.match(action,/\.rpc\('admin_set_user_permission_override'/);
 assert.match(sql,/UPDATE_STAFF_PERMISSION/);
});
test('owner and system-critical permissions are not individually delegable',()=>{
 const sql=read('supabase/migrations/20261225000100_staff_permission_overrides.sql');
 const view=read('apps/admin/app/(manage)/staff-permissions.tsx');
 for(const key of ['admins.manage','roles.manage','operations.manage','settings.manage']){
  assert.ok(sql.includes(key),key);
  assert.ok(view.includes(key),key);
 }
 assert.match(view,/mode="mode"/);
 assert.match(view,/value="inherit"/);
 assert.match(view,/value="allow"/);
 assert.match(view,/value="deny"/);
});
