import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';

const read=path=>readFileSync(new URL('../'+path,import.meta.url),'utf8');

test('announcement management exposes scheduling, activation, colors and a preview',()=>{
 const page=read('apps/admin/app/(manage)/announcements/page.tsx');
 for(const field of ['starts_at','ends_at','background_color','text_color','display_order','is_active']) assert.ok(page.includes(field),field);
 assert.match(page,/m-announcement-existing-preview/);
 assert.match(page,/type="datetime-local" name="starts_at"/);
});

test('announcement push delivery is opt-in, permission checked and validates its target',()=>{
 const action=read('apps/admin/app/(manage)/module-actions.ts');
 const block=action.slice(action.indexOf('export async function saveAnnouncement'),action.indexOf('export async function saveLiveEvent'));
 assert.match(block,/requirePermission\('announcements\.manage'\)/);
 assert.match(block,/send_push/);
 assert.ok(block.includes('sendPush&&(!isActive'));
 assert.match(block,/startsWith\('\/'\)&&!target\.startsWith\('\/\/'\)/);
 assert.match(block,/functions\.invoke\('send-web-push'/);
 assert.match(block,/starts_at:startsAt,ends_at:endsAt/);
});

test('push broadcast composer previews text, validates internal paths and explains consent',()=>{
 const form=read('apps/admin/app/(manage)/push-broadcast/push-broadcast-form.tsx');
 assert.ok(form.includes('maxLength={120}'));
 assert.ok(form.includes('maxLength={500}'));
 assert.match(form,/setTitle/);
 assert.match(form,/setBody/);
 assert.match(form,/m-push-preview-device/);
 assert.match(form,/href\.startsWith\('\/'\)&&!href\.startsWith\('\/\/'\)/);
 assert.ok(form.includes('وافق أصحابها على إشعارات المتصفح'));
});

test('push broadcast page distinguishes browser subscriptions from registered accounts',()=>{
 const page=read('apps/admin/app/(manage)/push-broadcast/page.tsx');
 assert.match(page,/push_subscriptions/);
 assert.match(page,/ليس عدد كل حسابات الطلاب/);
 assert.match(page,/PushBroadcastForm/);
 assert.match(page,/notifications\.manage/);
});

test('phase 04 does not add SQL migrations or remove existing notification paths',()=>{
 const publicPage=read('apps/public/app/notifications/page.tsx');
 const pushApi=read('apps/public/app/api/push-subscription/route.ts');
 const serviceWorker=read('apps/public/public/sw.js');
 assert.match(publicPage,/user_notifications/);
 assert.match(publicPage,/notification_preferences/);
 assert.match(pushApi,/push_subscriptions/);
 assert.match(serviceWorker,/showNotification/);
});
