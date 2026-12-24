import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const read=p=>readFileSync(new URL('../'+p,import.meta.url),'utf8');
test('reporting requires admin permission and reads real non-course metrics',()=>{
 const sql=read('supabase/migrations/20261224000200_scientific_platform_reports.sql');
 const page=read('apps/admin/app/(manage)/platform-reports.tsx');
 assert.match(sql,/admin_has_permission\('users\.view'\)/);
 assert.match(sql,/admin_has_permission\('dashboard\.view'\)/);
 assert.match(sql,/from public\.content_items/);
 assert.match(sql,/from public\.fatwa_submissions/);
 assert.match(page,/admin_platform_summary/);
 assert.doesNotMatch(page,/admin_learning_overview|admin_course_performance_report/);
});
test('CSV exports escape formulas and do not expose removed course features',()=>{
 const route=read('apps/admin/app/(manage)/reports/export/route.ts');
 assert.match(route,/requirePermission\('users\.view'\)/);
 assert.match(route,/replace\(\/"\/g,'""'\)/);
 assert.match(route,/\[=\+@-\]/);
 assert.match(route,/admin_user_accounts/);
 assert.match(route,/limit\(500\)/);
 assert.match(route,/cache-control/);
 assert.doesNotMatch(route,/admin_course_performance_report/);
});
test('analytics is reachable through permission-filtered admin navigation',()=>{
 const nav=read('apps/admin/app/(manage)/layout.tsx');
 assert.match(nav,/\['\/reports','التقارير والتحليلات','users\.view'\]/);
 assert.match(nav,/can\(identity,permission\)/);
});
