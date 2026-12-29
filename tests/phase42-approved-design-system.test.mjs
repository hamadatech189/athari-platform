import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {defaultVisualTheme,contrastRatio,parseVisualTheme,lightThemeStyles} from '../packages/shared/src/theme.mjs';
const read=p=>readFileSync(new URL('../'+p,import.meta.url),'utf8');
test('approved design colors and semantic contrast are consistent',()=>{
 const t=defaultVisualTheme;
 assert.deepEqual([t.primary,t.accent,t.background,t.surface,t.text,t.muted],['#111C32','#C5A66A','#F5F2EA','#FFFFFF','#242B35','#7B8490']);
 const vars=lightThemeStyles(t);
 assert.ok(contrastRatio(vars['--site-light-text'],t.surface)>=4.5);
 assert.ok(contrastRatio(vars['--site-light-muted'],t.surface)>=4.5);
 assert.ok(contrastRatio(vars['--site-light-action-text'],t.primary)>=4.5);
 assert.equal(parseVisualTheme({primary:'not-a-color',font:'bogus'}).primary,t.primary);
 assert.equal(parseVisualTheme({radius:'soft',font:'serif'}).font,'serif');
});
test('both apps use one local Arabic font and reusable UI styles',()=>{
 for(const app of ['public','admin'])assert.match(read('apps/'+app+'/app/globals.css'),/@athari\/shared\/ui.css/);
 const css=read('packages/shared/src/ui.css');for(const w of [400,500,600,700])assert.match(css,new RegExp('ibm-plex-sans-arabic/'+w+'\\.css'));
 const ui=read('packages/shared/src/ui.tsx');for(const name of ['Button','Card','Field','SearchForm','Breadcrumbs','Tabs','Pagination','Dropdown','StateCard','LoadingSkeleton','NotificationItem'])assert.match(ui,new RegExp('function '+name+'\\('));
 const dialog=read('packages/shared/src/ui-interactive.tsx');assert.match(dialog,/showModal/);assert.match(dialog,/ConfirmSubmit/);
});
test('public navigation links only to functional routes and admin sidebar is permission-filtered',()=>{
 const nav=read('apps/public/lib/navigation.ts');for(const path of ['/about','/books','/lessons','/clips','/fatwas'])assert.ok(nav.includes(path));assert.match(read('apps/public/app/site-chrome.tsx'),/PublicMainNavigation/);
 const admin=read('apps/admin/app/(manage)/layout.tsx');assert.match(admin,/can\(identity,permission\)/);assert.match(admin,/requireAdmin/);
 const shell=read('apps/admin/app/(manage)/admin-shell.tsx');assert.match(shell,/aria-expanded=\{mobileOpen\}/);assert.match(shell,/useModalFocus\(mobileOpen,panel,close,toggle\)/);assert.match(read('packages/shared/src/overlay.tsx'),/e.key==='Escape'/);assert.match(shell,/data-collapsed/);
});
test('appearance form shows stored values rather than overwriting owner preferences',()=>{
 const page=read('apps/admin/app/(manage)/operations/page.tsx');for(const k of ['primary','accent','surface','background','text','muted','font','radius','announcement_style'])assert.match(page,new RegExp('defaultValue=\\{visualTheme\\.'+k+'\\}'));
 assert.match(read('apps/admin/app/(manage)/operations/actions.ts'),/value:\{\.\.\.old,\.\.\.parsed.data\}/);
});
