import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

const root = new URL('../', import.meta.url);
const read = (path) => readFile(new URL(path, root), 'utf8');

test('homepage keeps the live content sources and server-rendered sections', async () => {
  const page = await read('apps/public/app/page.tsx');
  for (const required of ['identityArt()', 'homepage_sections', 'HOME_CONTENT_GROUPS.map',
    'list(source.kind', '<Cards rows={group.rows} media={visuals}/>',
  ]) assert.ok(page.includes(required), `missing homepage integration: ${required}`);
});

test('homepage offers five approved destinations without extra feature promotions', async () => {
  const page = await read('apps/public/app/page.tsx');
  for (const required of ['ath-home-hero', 'ath-home-shortcuts', 'PUBLIC_MAIN_LINKS.map', 'home-scholar-photo'])
    assert.ok(page.includes(required), `missing homepage experience: ${required}`);
  for (const removed of ['ath-home-live','ath-quick-tools','ath-home-bottom-actions','ath-home-fatwa','CourseCard','RecentList','InstallButton'])
    assert.ok(!page.includes(removed), `unexpected extra feature: ${removed}`);
  assert.ok(page.includes('/sheikh-imam-home.webp'));
});

test('homepage content previews do not render empty sections', async () => {
  const page = await read('apps/public/app/page.tsx');
  assert.ok(page.includes('group.rows.length>0'));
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
