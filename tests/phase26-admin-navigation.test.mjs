import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';

const read=path=>readFileSync(new URL('../'+path,import.meta.url),'utf8');

test('admin navigation keeps server-side permission filtering and all existing management routes',()=>{
 const layout=read('apps/admin/app/(manage)/layout.tsx');
 for(const route of ['/secure-panel','/content','/courses','/assessments','/grading','/push-broadcast','/announcements','/users','/reports','/administrators','/roles','/audit-logs','/settings','/operations']) assert.ok(layout.includes(route),route);
 assert.match(layout,/can\(identity,permission\)/);
 assert.match(layout,/role==='OWNER'/);
});

test('admin navigation is grouped by work area and offers accessible search',()=>{
 const nav=read('apps/admin/app/(manage)/admin-navigation.tsx');
 const layout=read('apps/admin/app/(manage)/layout.tsx');
 for(const group of ['إدارة المحتوى','التعليم والطلاب','التواصل والنشر','إدارة النظام']) assert.ok(layout.includes(group),group);
 assert.match(nav,/usePathname/);
 assert.match(nav,/type="search"/);
 assert.match(nav,/aria-label="ابحث في أقسام لوحة التحكم"/);
 assert.match(nav,/aria-current={active\?'page':undefined}/);
});

test('admin navigation supports collapsible groups and a mobile menu',()=>{
 const nav=read('apps/admin/app/(manage)/admin-navigation.tsx');
 assert.match(nav,/aria-expanded={mobileOpen}/);
 assert.match(nav,/aria-controls="manage-navigation-panel"/);
 assert.match(nav,/aria-expanded={!isCollapsed}/);
 assert.match(nav,/setCollapsed/);
 const css=read('apps/admin/app/(manage)/manage.css');
 assert.match(css,/@media\(max-width:900px\)/);
 assert.match(css,/\.manage-navigation-panel\.is-open/);
 assert.match(css,/prefers-reduced-motion:reduce/);
});

test('admin shell preserves logout, theme switch, user identity, and separate main content',()=>{
 const layout=read('apps/admin/app/(manage)/layout.tsx');
 assert.match(layout,/ThemeToggle/);
 assert.match(layout,/action={logout}/);
 assert.match(layout,/user\.email/);
 assert.match(layout,/<main className="manage-main">\{children\}<\/main>/);
});
