import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const read=path=>readFileSync(new URL('../'+path,import.meta.url),'utf8');

test('tasbeeh persists total, current round, daily count, selected phrase and best round',()=>{
 const page=read('apps/public/app/tasbeeh-client.tsx');
 assert.match(page,/athari-digital-tasbeeh-v1/);
 for(const field of ['count','target','phrase','total','today','day','best']) assert.match(page,new RegExp(`\\b${field}\\b`));
 assert.match(page,/localStorage\.setItem/);
 assert.match(page,/localStorage\.getItem/);
});

test('tasbeeh does not reset the count automatically when the target is reached',()=>{
 const page=read('apps/public/app/tasbeeh-client.tsx');
 assert.match(page,/const count = current\.count \+ 1/);
 assert.doesNotMatch(page,/current\.count >= current\.target \? 1/);
 assert.match(page,/يمكنك مواصلة الذكر دون تصفير العدد/);
});

test('tasbeeh supports undo, deliberate reset confirmation, vibration and optional sound',()=>{
 const page=read('apps/public/app/tasbeeh-client.tsx');
 assert.match(page,/تراجع عن آخر تسبيحة/);
 assert.match(page,/window\.confirm/);
 assert.match(page,/navigator\.vibrate/);
 assert.match(page,/AudioContextClass/);
 assert.match(page,/setSound/);
});

test('tasbeeh validates saved values and keeps guest access without login',()=>{
 const page=read('apps/public/app/tasbeeh-client.tsx');
 assert.match(page,/Number\.isSafeInteger/);
 assert.match(page,/options\.includes/);
 assert.match(page,/33, 100, 500, 1000/);
 const route=read('apps/public/app/tasbeeh/page.tsx');
 assert.match(route,/TasbeehClient/);
 assert.doesNotMatch(route,/requireAccount|redirect\(['"]\/login/);
});

test('maintenance mode remains owner-controlled, shows a 503 page and retains its memory game and local counter',()=>{
 const action=read('apps/admin/app/(manage)/operations/actions.ts');
 const page=read('apps/admin/app/(manage)/operations/page.tsx');
 const proxy=read('apps/public/proxy.ts');
 assert.match(action,/requireOwner/);
 assert.match(action,/maintenance:z\.boolean\(\)/);
 assert.match(page,/name="maintenance"/);
 assert.match(page,/name="maintenance_message"/);
 assert.match(proxy,/status:503/);
 assert.match(proxy,/athari-maintenance-dhikr-v1/);
 assert.match(proxy,/طابق الرموز/);
 assert.match(proxy,/localStorage\.setItem/);
});
