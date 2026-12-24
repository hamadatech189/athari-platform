import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const read=path=>readFileSync(new URL('../'+path,import.meta.url),'utf8');

test('library page keeps account privacy, pagination and existing favorites and reading progress queries',()=>{
 const page=read('apps/public/app/library/page.tsx');
 assert.match(page,/requireAccount\('\/library'\)/);
 assert.match(page,/from\('favorites'\)/);
 assert.match(page,/from\('reading_progress'\)/);
 assert.match(page,/from\('media_progress'\)|RecentList/);
 assert.match(page,/SavedMaterials/);
 assert.match(page,/archive-pages/);
});

test('saved materials can be searched by title and summary and filtered by content type',()=>{
 const component=read('apps/public/app/library/saved-materials.tsx');
 assert.match(component,/useState/);
 assert.match(component,/useMemo/);
 assert.match(component,/toLocaleLowerCase/);
 assert.match(component,/kind==='all'\|\|x\.kind===kind/);
 assert.match(component,/aria-pressed/);
 assert.match(component,/لا توجد نتائج مطابقة/);
});

test('saved material links preserve the public content routes and show summaries',()=>{
 const component=read('apps/public/app/library/saved-materials.tsx');
 assert.match(component,/book:'books'/);
 assert.match(component,/transcript:'transcripts'/);
 assert.match(component,/clip:'clips'/);
 assert.match(component,/fatwa:'fatwas'/);
 assert.match(component,/item\.summary/);
});

test('library workspace retains custom lists, media progress and account-scoped API usage',()=>{
 const workspace=read('apps/public/app/library-workspace.tsx');
 assert.match(workspace,/api\/library-lists/);
 assert.match(workspace,/api\/media-progress/);
 assert.match(workspace,/createList/);
 assert.match(workspace,/addToList/);
 assert.match(workspace,/removeItem/);
 assert.match(workspace,/استكمال الاستماع والمشاهدة/);
});

test('library filtering is responsive and uses existing design tokens',()=>{
 const css=read('apps/public/app/globals.css');
 assert.match(css,/ath-library-saved-grid/);
 assert.match(css,/@media\(max-width:850px\)/);
 assert.match(css,/@media\(max-width:520px\)/);
 assert.match(css,/var\(--surface\)/);
 assert.match(css,/var\(--line\)/);
});
