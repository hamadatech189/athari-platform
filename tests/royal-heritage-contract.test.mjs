import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const read=p=>readFileSync(new URL('../'+p,import.meta.url),'utf8');
test('developer credit uses the exact verified portfolio URL and is rendered in both products',()=>{
 const index=read('packages/shared/src/index.ts'),ui=read('packages/shared/src/ui.tsx');
 assert.match(index,/https:\/\/hamada-portfolio-c70\.pages\.dev\//);
 assert.match(ui,/href=\{DEVELOPER_URL\}/);assert.match(ui,/rel="noopener noreferrer"/);
 for(const page of ['apps/public/app/site-chrome.tsx','apps/public/app/auth-frame.tsx','apps/admin/app/auth-frame.tsx','apps/admin/app/(manage)/admin-shell.tsx'])assert.match(read(page),/<DeveloperCredit\/>/);
});
test('archive design preserves type-specific links, filtering and real archive records',()=>{
 const archive=read('apps/public/app/archive-ui.tsx'),masthead=read('apps/public/app/archive-masthead.tsx');
 assert.match(archive,/list\(kind,/);assert.match(archive,/<ArchiveFilter/);assert.match(archive,/<ArchiveMasthead/);
 assert.match(masthead,/href="\/ask-fatwa"/);assert.match(masthead,/data-kind=\{kind/);
});
test('publication meters use actual authorized database counts, not invented analytics',()=>{
 const dashboard=read('apps/admin/app/secure-panel/page.tsx');
 assert.match(dashboard,/stateCounts\.reduce/);assert.match(dashboard,/progress value=\{count\}/);assert.match(dashboard,/can\(identity/);
});
