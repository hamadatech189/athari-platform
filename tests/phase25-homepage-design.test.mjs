import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

const root = new URL('../', import.meta.url);
const read = (path) => readFile(new URL(path, root), 'utf8');

test('homepage keeps the live content sources and server-rendered sections', async () => {
  const page = await read('apps/public/app/page.tsx');
  for (const required of [
    'identityArt()', 'categories()', 'liveSetting()', "homepage_sections",
    "content_views", 'RecentList', 'InstallButton', '<Cards rows={groups[i].rows} media={visuals} />',
  ]) assert.ok(page.includes(required), `missing homepage integration: ${required}`);
});

test('homepage includes clear visitor paths and optional account benefits', async () => {
  const page = await read('apps/public/app/page.tsx');
  for (const required of [
    'ath-home-hero', 'ath-home-shortcuts', 'ath-home-section-grid',
    'أنشئ حسابًا مجانيًا', 'تصفح المحتوى العام متاح دون تسجيل',
    'ath-home-fatwa', 'ath-home-bottom-actions',
  ]) assert.ok(page.includes(required), `missing homepage experience: ${required}`);
  assert.ok(!page.includes('تسجيل الدخول إجباري'));
  assert.ok(page.includes('/sheikh-imam-home.webp'));
});

test('homepage section cards do not render empty configured sections', async () => {
  const page = await read('apps/public/app/page.tsx');
  assert.ok(page.includes('if (!s || !groups[i]?.rows?.length) return null;'));
});

test('shared theme tokens use the agreed navy, gold, and ivory palette in both themes', async () => {
  const tokens = await read('packages/shared/src/tokens.css');
  for (const value of ['#111c32', '#1d2b45', '#c5a66a', '#f5f2ea', '#ffffff', '#242b35', '#7b8490']) {
    assert.ok(tokens.toLowerCase().includes(value), `missing palette value ${value}`);
  }
  assert.ok(tokens.includes(":root[data-theme='dark']"));
});

test('homepage responsive styles include reduced-motion support', async () => {
  const css = await read('apps/public/app/globals.css');
  assert.ok(css.includes('.ath-home-hero'));
  assert.ok(css.includes('@media(max-width:640px)'));
  assert.ok(css.includes('@media(prefers-reduced-motion:reduce)'));
  assert.ok(css.includes('.ath-announcement-card'));
});
