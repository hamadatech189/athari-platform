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
  assert.match(layout, /<html lang="ar" dir="rtl"/);
});

test('homepage keeps live archive data and uses the redesigned editorial sections', () => {
  assert.match(home, /identityArt\(\)/);
  assert.match(home, /categories\(\)/);
  assert.match(home, /liveSetting\(\)/);
  assert.match(home, /content_views/);
  assert.match(home, /<Cards rows=/);
  assert.match(home, /home-hero/);
  assert.match(home, /home-shortcuts/);
  assert.match(home, /home-fatwa/);
  assert.match(home, /home-sections/);
  assert.match(home, /transcripts:\s*'transcript'/);
  assert.match(home, /Promise\.all\(SECTIONS\.map/);
  assert.match(home, /<Cards rows=\{groups\[i\]\.rows\}/);
  assert.doesNotMatch(home, /fake|demo data|بيانات تجريبية/i);
});

test('site chrome retains authenticated account navigation, theme control and developer credit', () => {
  assert.match(chrome, /const\s*\[\s*(\w+)[^\]]*\]\s*=\s*await\s+Promise\.all\(\[\s*supabase\(\)[\s\S]*?\b\1\.auth\.getUser\(\)/);
  assert.match(chrome, /ThemeToggle/);
  assert.match(chrome, /DEVELOPER/);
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
