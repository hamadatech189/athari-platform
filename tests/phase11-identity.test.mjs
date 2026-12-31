import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const read = path => readFileSync(new URL(path, import.meta.url), 'utf8');

const tokens = read('../packages/shared/src/tokens.css');
const home = read('../apps/public/app/page.tsx');
const chrome = read('../apps/public/app/site-chrome.tsx');
const css = read('../apps/public/app/globals.css');
const layout = read('../apps/public/app/layout.tsx');

test('Shared tokens use the navy, ivory and gold palette in both themes', () => {
  for (const value of ['#111c32','#1d2b45','#c5a66a','#f5f2ea','#ffffff']) assert.ok(tokens.toLowerCase().includes(value));
  assert.match(tokens, /:root\[data-theme='dark'\]/);
  assert.match(layout, /<html[^>]*lang="ar" dir="rtl"/);
});

test('homepage keeps live archive data in the five approved sections', () => {
  assert.match(home, /identityArt\(\)/);
  assert.match(home, /homepage_sections/);
  assert.match(home, /HOME_CONTENT_GROUPS.map/);
  assert.match(home, /list\(source.kind/);
  assert.match(home, /<Cards rows=\{group.rows\}/);
  assert.match(home, /home-hero/);
  assert.match(home, /home-shortcuts/);
  assert.match(home, /PUBLIC_MAIN_LINKS.map/);
  assert.doesNotMatch(home, /fake|demo data|بيانات تجريبية/i);
});

test('site chrome retains authenticated account navigation, theme control and developer credit', () => {
  assert.match(chrome, /const\s*\[\s*(\w+)[^\]]*\]\s*=\s*await\s+Promise\.all\(\[\s*supabase\(\)[\s\S]*?\b\1\.auth\.getUser\(\)/);
  assert.match(chrome, /ThemeToggle/);
  assert.match(chrome, /DeveloperCredit/);
  assert.match(chrome, /shell ath-footer-layout/);
  assert.match(chrome, /privacy/);
  assert.match(chrome, /terms/);
});

test('new responsive design respects reduced motion and small screens', () => {
  assert.match(css, /@media\s*\(max-width:\s*640px\)/);
  assert.match(css, /@media\s*\(max-width:\s*460px\)/);
  assert.match(css, /prefers-reduced-motion:\s*reduce/);
  assert.match(css, /overflow(?:-x)?:\s*auto/);
});
