import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const read=path=>readFileSync(new URL('../'+path,import.meta.url),'utf8');

test('announcement dismissal is remembered persistently per announcement across browser sessions',()=>{
 const page=read('apps/public/app/announcement-spotlight.tsx');
 assert.match(page,/athari-dismissed-announcements-v2/);
 assert.match(page,/localStorage\.getItem/);
 assert.match(page,/localStorage\.setItem/);
 assert.doesNotMatch(page,/sessionStorage/);
 assert.match(page,/dismissed\.includes\(item\.id\)/);
});

test('announcement display style follows the configured visual theme',()=>{
 const component=read('apps/public/app/announcement-spotlight.tsx');
 const header=read('apps/public/app/site-chrome.tsx');
 assert.match(component,/displayStyle\?: 'card' \| 'bar' \| 'minimal'/);
 assert.match(component,/ath-announcement-\$\{displayStyle==='card'\?'mode-card':displayStyle\}/);
 assert.match(header,/visualTheme/);
 assert.match(header,/displayStyle=\{theme\.announcement_style\}/);
 const css=read('apps/public/app/globals.css');
 for(const style of ['ath-announcement-bar','ath-announcement-minimal']) assert.ok(css.includes(style),style);
});

test('announcement campaign dashboard separates active, scheduled and ended items',()=>{
 const page=read('apps/admin/app/(manage)/announcements/page.tsx');
 assert.match(page,/activeCount/);
 assert.match(page,/scheduledCount/);
 assert.match(page,/endedCount/);
 assert.match(page,/m-announcement-metrics/);
 assert.match(page,/starts_at/);
 assert.match(page,/ends_at/);
});

test('announcement management keeps permission checks, time windows and optional explicit push sending',()=>{
 const page=read('apps/admin/app/(manage)/announcements/page.tsx');
 const actions=read('apps/admin/app/(manage)/module-actions.ts');
 assert.match(page,/requirePermission\('announcements\.manage'\)/);
 assert.match(page,/name="send_push"/);
 assert.match(actions,/export async function saveAnnouncement/);
 assert.match(actions,/requirePermission\('announcements\.manage'\)/);
 assert.match(actions,/functions\.invoke\('send-web-push'/);
 assert.match(actions,/startsAt&&endsAt/);
});

test('push broadcast is opt-in and reports device delivery outcomes without claiming all registered users',()=>{
 const page=read('apps/admin/app/(manage)/push-broadcast/page.tsx');
 const form=read('apps/admin/app/(manage)/push-broadcast/push-broadcast-form.tsx');
 const actions=read('apps/admin/app/(manage)/module-actions.ts');
 assert.match(page,/اشتراكات المتصفح، وليس عدد كل حسابات الطلاب/);
 assert.match(form,/وافق أصحابها على إشعارات المتصفح/);
 assert.match(actions,/push-broadcast\?sent=/);
 assert.match(actions,/expired/);
 assert.match(actions,/failed/);
});
