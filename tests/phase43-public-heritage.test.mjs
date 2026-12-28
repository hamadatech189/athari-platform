import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {isAccountRoute} from '../apps/public/lib/protected-route.mjs';
const read=p=>readFileSync(new URL('../'+p,import.meta.url),'utf8');
test('guest archive routes stay open while personal sections remain protected',()=>{
 for(const p of ['/books','/books/one','/lessons','/series/one/2','/clips','/fatwas','/search','/about','/ask-fatwa/track'])assert.equal(isAccountRoute(p),false);
 for(const p of ['/account','/library','/notifications','/achievements'])assert.equal(isAccountRoute(p),true);
});
test('written benefits require an approved source, publication guard, and detail RLS',()=>{
 const sql=read('supabase/maintenance/20261228_phase3_benefits.sql');
 assert.match(sql,/articles enable row level security/);assert.match(sql,/create policy read_detail/);assert.match(sql,/length\(trim\(source\)\)>0/);assert.match(sql,/c\.status='Published'/);assert.match(sql,/c\.deleted_at is null/);
});
test('private question tracking stores a hash and omits contact details',()=>{
 const actions=read('apps/public/app/fatwa-actions.ts'),sql=read('supabase/maintenance/20261228_phase3_fatwa_tracking.sql');
 assert.match(actions,/randomBytes\(24\)/);assert.match(actions,/createHash\('sha256'\)/);assert.match(actions,/httpOnly:true/);assert.match(actions,/consent:z.literal\('on'\)/);assert.match(sql,/returns table\(status text, answer text, created_at timestamptz\)/);assert.match(sql,/case when f.status in \('answered','published','needs_info'\)/);
});
test('sitemap only includes published material and archive filters preserve type',()=>{
 const s=read('apps/public/app/sitemap.ts');assert.match(s,/eq\('status','Published'\)/);assert.match(s,/is\('deleted_at',null\)/);assert.match(s,/published_at.lte.now/);
 assert.match(read('apps/public/app/archive-filter.tsx'),/query\.type/);
});
