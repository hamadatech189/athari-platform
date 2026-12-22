import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const read = path => readFileSync(new URL(path, import.meta.url), 'utf8');

const tokens = read('../packages/shared/src/tokens.css');
const home = read('../apps/public/app/page.tsx');
const chrome = read('../apps/public/app/site-chrome.tsx');
const css = read('../apps/public/app/globals.css');
const layout = read('../apps/public/app/layout.tsx');

test('identity uses the specified navy, indigo and violet palette in both themes', () => {
  for (const value of ['#111827', '#312e81', '#4f46e5', '#8b5cf6', '#c4b5fd', '#f8fafc', '#cbd5e1']) assert.ok(tokens.toLowerCase().includes(value));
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
  assert.match(home, /list\('transcript', \{\}, 3\)/);
  assert.match(home, /التفريغات العلمية/);
  assert.doesNotMatch(home, /fake|demo data|بيانات تجريبية/i);
});

test('site chrome retains authenticated account navigation, theme control and developer credit', () => {
  assert.match(chrome, /client\.auth\.getUser\(\)/);
  assert.match(chrome, /ThemeToggle/);
  assert.match(chrome, /DEVELOPER/);
  assert.match(chrome, /site-footer__links/);
  assert.match(chrome, /privacy/);
  assert.match(chrome, /terms/);
});

test('new responsive design respects reduced motion and small screens', () => {
  assert.match(css, /@media \(max-width: 700px\)/);
  assert.match(css, /@media \(max-width: 420px\)/);
  assert.match(css, /prefers-reduced-motion: reduce/);
  assert.match(css, /overflow-x: auto/);
});
