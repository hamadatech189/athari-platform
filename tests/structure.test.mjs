import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, existsSync } from 'node:fs';
const read = path => readFileSync(new URL('../'+path, import.meta.url), 'utf8');
test('independent applications and scripts', () => {
 const pub = JSON.parse(read('apps/public/package.json'));
 const adm = JSON.parse(read('apps/admin/package.json'));
 assert.notEqual(pub.name, adm.name); assert.match(pub.scripts.dev,/3000/); assert.match(adm.scripts.dev,/3001/);
});
test('admin entry points route to guarded panel', () => {
 assert.match(read('apps/admin/app/dashboard/route.ts'), /secure-panel/);
 assert.match(read('apps/admin/app/secure-panel/page.tsx'), /await requirePermission\('dashboard\.view'\)/);
 assert.match(read('apps/admin/lib/access.ts'), /getUser/);
 assert.match(read('apps/admin/lib/access.ts'), /aal2/);
 assert.match(read('apps/admin/next.config.ts'), /noindex, nofollow/);
});
test('six planned archive sections and no public admin navigation', () => {
 for (const key of ['audio','video','books','series','clips','fatwas']) assert.ok(read('packages/shared/src/index.ts').includes(`key: '${key}'`));
 assert.doesNotMatch(read('apps/public/app/site-chrome.tsx'), /href=["'][^"']*admin/);
});
test('secret exclusions and environment templates', () => {
 assert.match(read('.gitignore'), /\.env\*/);
 for (const app of ['public','admin']) { const env = read(`apps/${app}/.env.example`); assert.doesNotMatch(env,/service_role|SECRET_KEY/); assert.ok(existsSync(new URL(`../apps/${app}/app/layout.tsx`,import.meta.url))); }
});
