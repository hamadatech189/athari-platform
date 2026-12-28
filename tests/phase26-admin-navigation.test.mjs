import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const read=p=>readFileSync(new URL('../'+p,import.meta.url),'utf8');
test('side admin navigation is permission gated and includes approved course management',()=>{
 const layout=read('apps/admin/app/(manage)/layout.tsx');
 for(const route of ['/secure-panel','/content','/books','/fatwa-inbox','/community','/announcements','/users','/reports','/administrators','/roles','/audit-logs','/settings']) assert.ok(layout.includes(route),route);
 assert.match(layout,/\['\/courses','الدورات العلمية','courses\.manage'\]/);
 assert.match(layout,/\/assessments.*assessments\.manage/);assert.match(layout,/\/certificates.*certificates\.manage/);
 assert.match(layout,/can\(identity,permission\)/);
 assert.match(layout,/role==='OWNER'/);
});
test('side navigation has search, collapsible groups and mobile menu',()=>{
 const nav=read('apps/admin/app/(manage)/admin-navigation.tsx');
 const css=read('apps/admin/app/(manage)/manage.css');
 assert.match(nav,/type="search"/);
 assert.match(nav,/aria-expanded={mobileOpen}/);
 assert.match(nav,/aria-expanded={!isCollapsed}/);
 assert.match(nav,/aria-current={active\?'page':undefined}/);
 assert.match(css,/\.manage-navigation-panel\.is-open/);
 assert.match(css,/\.manage-group-list/);
 assert.match(css,/@media\(max-width:900px\)/);
 assert.match(css,/prefers-reduced-motion:reduce/);
});
test('admin shell retains theme switch, logout and main content',()=>{
 const layout=read('apps/admin/app/(manage)/layout.tsx');
 assert.match(layout,/ThemeToggle/);
 assert.match(layout,/action={logout}/);
 assert.match(layout,/user\.email/);
 const shell=read('apps/admin/app/(manage)/admin-shell.tsx');
 assert.match(shell,/<main className="manage-main phase2-admin-content"/);
 assert.match(shell,/data-collapsed/);
 assert.match(shell,/Breadcrumbs/);
});
