import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {spawnSync} from 'node:child_process';
import {fileURLToPath} from 'node:url';
import {parseEnv,validateReleaseEnvironment} from '../scripts/release-preflight.mjs';

const read=path=>readFileSync(new URL(`../${path}`,import.meta.url),'utf8');

test('release preflight parses dotenv assignments without printing values',()=>{
  const parsed=parseEnv('# comment\nexport A=plain\nB="quoted value"\nC=\'another value\'\nINVALID LINE');
  assert.deepEqual(parsed,{A:'plain',B:'quoted value',C:'another value'});
});

test('release preflight fails when Git cannot inspect tracked files',()=>{
  const script=fileURLToPath(new URL('../scripts/release-preflight.mjs',import.meta.url));
  const result=spawnSync(process.execPath,[script],{encoding:'utf8',env:{
    ...process.env,PATH:'',Path:'',
    NEXT_PUBLIC_SUPABASE_URL:'https://example.supabase.co',
    NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY:'sb_publishable_test',
    NEXT_PUBLIC_SITE_URL:'https://example.test',STORAGE_PROVIDER:'supabase'
  }});
  assert.equal(result.status,1);
  assert.match(result.stderr,/Could not inspect tracked files with Git/);
});

test('release preflight accepts matching HTTPS Supabase origins and rejects public secrets',()=>{
  const base={
    publicEnv:{NEXT_PUBLIC_SUPABASE_URL:'https://project.supabase.co',NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY:'sb_publishable_test',NEXT_PUBLIC_SITE_URL:'https://imam-alathri.cc',STORAGE_PROVIDER:'supabase'},
    adminEnv:{NEXT_PUBLIC_SUPABASE_URL:'https://project.supabase.co',NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY:'sb_publishable_test',STORAGE_PROVIDER:'supabase'},
    processEnv:{},gitTracked:[]
  };
  assert.deepEqual(validateReleaseEnvironment(base).errors,[]);
  const leaked=validateReleaseEnvironment({...base,publicEnv:{...base.publicEnv,SUPABASE_SERVICE_ROLE_KEY:'must-not-be-here'}});
  assert.ok(leaked.errors.some(x=>x.includes('SUPABASE_SERVICE_ROLE_KEY')));
  const mismatch=validateReleaseEnvironment({...base,adminEnv:{...base.adminEnv,NEXT_PUBLIC_SUPABASE_URL:'https://other.supabase.co'}});
  assert.ok(mismatch.errors.some(x=>x.includes('same Supabase project')));
});

test('reading progress mutations are same-origin, bounded and restricted to published books',()=>{
  const route=read('apps/public/app/api/reading-progress/route.ts');
  assert.match(route,/function sameOrigin/);
  assert.match(route,/if\(!sameOrigin\(request\)\)/);
  assert.match(route,/maxBodyBytes=2048/);
  assert.match(route,/\.eq\('user_id',user\.id\)/);
  assert.match(route,/\.eq\('kind','book'\)\.eq\('status','Published'\)/);
  assert.match(route,/published_at\.is\.null,published_at\.lte\.now/);
});

test('production security headers include HSTS only for production or explicit HTTPS hosting',()=>{
  for(const file of ['apps/public/next.config.ts','apps/admin/next.config.ts']){
    const source=read(file);
    assert.match(source,/X-Content-Type-Options/);
    assert.match(source,/X-Permitted-Cross-Domain-Policies/);
    assert.match(source,/VERCEL_ENV === 'production' \|\| process\.env\.ATHARI_ENABLE_HSTS === 'true'/);
    assert.match(source,/Strict-Transport-Security/);
  }
});

test('release database migration is additive and adds targeted sitemap/popular indexes',()=>{
  const sql=read('supabase/migrations/20261214001700_release_hardening.sql');
  for(const name of ['content_public_sitemap_idx','series_public_sitemap_idx','content_views_popular_idx'])assert.match(sql,new RegExp(name));
  assert.match(sql,/include\(kind,published_at\)/i);
  assert.doesNotMatch(sql,/\b(drop table|truncate|delete from)\b/i);
  assert.match(read('supabase/checks/phase15_release_hardening_acceptance.sql'),/PHASE_15_RELEASE_HARDENING_CHECKS_PASSED/);
});

test('database backup script verifies archive readability and warns about object storage',()=>{
  const script=read('scripts/backup-database.ps1');
  assert.match(script,/SUPABASE_DB_URL/);
  assert.match(script,/--format=custom/);
  assert.match(script,/\$pgRestore\.Source --list/);
  assert.match(script,/SHA256/);
  assert.match(script,/does not include Supabase Storage or Cloudflare R2 object bytes/);
  assert.doesNotMatch(script,/Write-Output\s+\$env:SUPABASE_DB_URL/);
});

test('GitHub quality workflow does not deploy and gates database-backed build on test secrets',()=>{
  const workflow=read('.github/workflows/quality.yml');
  assert.match(workflow,/npm ci/);
  assert.match(workflow,/npm test/);
  assert.match(workflow,/npm run lint/);
  assert.match(workflow,/npm run typecheck/);
  assert.match(workflow,/vars\.ATHARI_CI_BUILD == 'true'/);
  assert.doesNotMatch(workflow,/vercel deploy|production deploy/i);
});

test('private account, library, notification and authentication pages are explicitly noindex',()=>{
  for(const path of [
    'apps/public/app/account/page.tsx',
    'apps/public/app/library/page.tsx',
    'apps/public/app/notifications/page.tsx',
    'apps/public/app/login/page.tsx',
    'apps/public/app/register/page.tsx',
    'apps/public/app/forgot-password/page.tsx',
    'apps/public/app/reset-password/page.tsx',
    'apps/public/app/search/page.tsx',
  ])assert.match(read(path),/import \{noIndex\} from '\.\.\/\.\.\/lib\/seo';[\s\S]*?export const metadata=noIndex;/,path);
});
