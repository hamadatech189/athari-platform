import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
const read = (path) => readFileSync(new URL(`../${path}`, import.meta.url), 'utf8');

test('active admin announcements are fetched through the public read-only RPC and shown as a dismissible top ticker', () => {
  const chrome = read('apps/public/app/site-chrome.tsx');
  const modal = read('apps/public/app/announcement-spotlight.tsx');
  assert.match(chrome, /rpc\('active_announcements_v2'\)/);
  assert.match(chrome, /<AnnouncementSpotlight/);
  assert.match(modal, /aria-label="إعلانات المنصة"/);
  assert.match(chrome, /<header[\s\S]*<AnnouncementSpotlight/);
  assert.match(modal, /localStorage\.setItem/);
  assert.match(modal, /noopener noreferrer/);
});

test('digital tasbeeh has a public route and persists the visitor progress locally', () => {
  const page = read('apps/public/app/tasbeeh/page.tsx');
  const widget = read('apps/public/app/tasbeeh-client.tsx');
  assert.match(page, /TasbeehClient/);
  assert.match(widget, /localStorage\.setItem/);
  assert.match(widget, /localStorage\.getItem/);
  assert.match(widget, /navigator\.vibrate/);
  assert.match(widget, /value\.total/);
});

test('guest homepage lists only the approved sections; account signup remains optional', () => {
  const home = read('apps/public/app/page.tsx');
  const chrome = read('apps/public/app/site-chrome.tsx');
  const login = read('apps/public/app/login/page.tsx');
  assert.match(home, /PUBLIC_MAIN_LINKS.map/);
  assert.match(home, /<Cards rows=/);
  assert.doesNotMatch(home, /href="\/tasbeeh"|<RecentList\/>|href="\/courses"/);
  assert.match(chrome, /user \? '\/account' : '\/login'/);
  assert.match(login, /href="\/register"/);
});

test('maintenance response is a temporary 503 page with working saved tasbeeh and memory game', () => {
  const proxy = read('apps/public/proxy.ts');
  assert.match(proxy, /status:503/);
  assert.match(proxy, /athari-maintenance-dhikr-v1/);
  assert.match(proxy, /localStorage\.setItem/);
  assert.match(proxy, /game-grid/);
  assert.match(proxy, /طابق الرموز/);
});

test('admin announcement page explains the visitor ticker workflow', () => {
  const admin = read('apps/admin/app/(manage)/announcements/page.tsx');
  assert.match(admin, /الشريط الإعلاني المتحرك/);
  assert.match(admin, /إنشاء رسالة جديدة/);
  assert.match(admin, /is_active/);
});
