import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const read=p=>readFileSync(new URL('../'+p,import.meta.url),'utf8');
test('public drawer mounts outside the sticky header; inline announcements never lock scrolling',()=>{
 for(const file of ['site-drawer']){
  const src=read('apps/public/app/'+file+'.tsx');
  assert.match(src,/createPortal/);
  assert.match(src,/document\.body/);
  assert.match(src,/useModalFocus/);
 }
 const shared=read('packages/shared/src/overlay.tsx');
 assert.match(shared,/lockPageScroll/);assert.doesNotMatch(read('apps/public/app/announcement-spotlight.tsx'),/useModalFocus|createPortal/);assert.match(shared,/saved\.body/);assert.match(shared,/e\.key==='Escape'/);
});
test('notification popovers are viewport-clamped in both applications',()=>{
 for(const file of ['apps/public/app/notification-bell.tsx','apps/admin/app/(manage)/admin-alert-bell.tsx'])assert.match(read(file),/FloatingPopover/);
 const shared=read('packages/shared/src/overlay.tsx');
 assert.match(shared,/viewport-w-gutter/);assert.match(shared,/visualViewport/);assert.match(shared,/maxHeight/);
});
test('phone forms, lesson layouts, and tables get responsive rules',()=>{
 const admin=read('apps/admin/app/(manage)/manage.css'), publicCss=read('apps/public/app/globals.css');
 assert.match(admin,/\.m-form \.m-grid\{grid-template-columns:minmax\(0,1fr\)/);
 assert.match(admin,/data-mobile-cards=true/);
 assert.match(read('apps/admin/app/(manage)/content-list.tsx'),/data-label=/);
 assert.match(publicCss,/\.edu-video-grid\{display:grid/);
 assert.match(publicCss,/\.edu-watch-layout\{grid-template-columns:minmax\(0,1fr\)/);
 assert.match(read('apps/public/app/experience-client.tsx'),/ResizeObserver/);
});
