import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';

const read = (path) => readFile(new URL(`../${path}`, import.meta.url), 'utf8');

test('Phase 9 migration is additive and defines the RBAC model', async () => {
  const sql = await read('supabase/migrations/20261214001300_admin_rbac.sql');
  for (const token of [
    'create table public.admin_permissions',
    'create table public.admin_roles',
    'create table public.admin_role_permissions',
    'create table public.admin_invitations',
    'add column role_id uuid',
    "('general_manager'",
    "('content_manager'",
    "('publisher'",
    "('reviewer'",
    "('books_manager'",
    "('audio_manager'",
    "('video_manager'",
    'public.admin_accept_invitation',
    'public.admin_assign_role',
    'public.admin_save_role',
    'public.admin_set_content_status',
    'Publish permission required',
    'notify pgrst',
  ]) assert.ok(sql.includes(token), `Missing migration feature: ${token}`);
  assert.doesNotMatch(sql, /\b(drop\s+table|truncate\s+table)\b/i);
});

test('admin application gates routes and server actions by permissions', async () => {
  const [access, layout, actions, team, accept, uploads] = await Promise.all([
    read('apps/admin/lib/access.ts'),
    read('apps/admin/app/(manage)/layout.tsx'),
    read('apps/admin/app/(manage)/actions.ts'),
    read('apps/admin/app/(manage)/[section]/page.tsx'),
    read('apps/admin/app/accept-invite/page.tsx'),
    read('apps/admin/app/(manage)/upload-actions.ts'),
  ]);
  assert.ok(access.includes('requirePermission'));
  assert.ok(layout.includes("'roles.manage'"));
  assert.ok(actions.includes("c.rpc('admin_assign_role'"));
  assert.ok(actions.includes("c.rpc('admin_create_invitation'"));
  assert.ok(actions.includes("c.rpc('admin_accept_invitation'"));
  assert.ok(team.includes('admin_roles_catalog'));
  assert.ok(team.includes('admin_team_accounts'));
  assert.ok(accept.includes('acceptAdminInvite'));
  assert.ok(uploads.includes("requirePermission('media.manage')"));
});
