import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const read=p=>readFileSync(new URL('../'+p,import.meta.url),'utf8');
test('analytics RPCs are permission gated and expose overview, course and assessment aggregates',()=>{
 const sql=read('supabase/migrations/20261216001000_admin_learning_analytics.sql');
 assert.equal((sql.match(/admin_has_permission\('users\.view'\)/g)||[]).length,3);
 for(const name of ['admin_learning_overview','admin_course_performance_report','admin_assessment_performance_report']) assert.ok(sql.includes(name));
 assert.match(sql,/students_with_activity_30d/);
 assert.match(sql,/average_progress/);
 assert.match(sql,/pass_rate/);
});
test('reports page loads overview and performance reports and exposes CSV exports',()=>{
 const page=read('apps/admin/app/(manage)/[section]/page.tsx');
 const start=page.indexOf('async function ReportsPage');
 const end=page.indexOf('type StudentReportRow',start);
 const block=page.slice(start,end);
 for(const item of ['admin_learning_overview','admin_course_performance_report','admin_assessment_performance_report','/reports/export?type=students','/reports/export?type=courses','/reports/export?type=assessments']) assert.ok(block.includes(item),item);
});
test('CSV export is permission gated, escapes cells, and has bounded student pagination',()=>{
 const route=read('apps/admin/app/(manage)/reports/export/route.ts');
 assert.match(route,/requirePermission\('users\.view'\)/);
 assert.match(route,/replace\(\/"\/g,'""'\)/);
 assert.match(route,/p_limit:100,p_offset:offset/);
 assert.match(route,/cache-control/);
 assert.match(route,/athari-students\.csv/);
});
test('reports navigation is shown only to staff with users.view',()=>{
 const layout=read('apps/admin/app/(manage)/layout.tsx');
 assert.match(layout,/\['\/reports','التقارير والتحليلات','users\.view'\]/);
});
