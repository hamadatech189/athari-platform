import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

const source = await readFile(new URL('../apps/public/app/book-reader.tsx', import.meta.url), 'utf8');

test('book reader persists zoom preference safely on the current device', () => {
  assert.match(source, /athari-book-zoom/);
  assert.match(source, /const\s+(\w+)\s*=\s*Number\(savedZoom\);[\s\S]*?Number\.isFinite\(\1\)\s*&&\s*\1\s*>=\s*50\s*&&\s*\1\s*<=\s*200\s*\?\s*\1\s*:\s*100/);
  assert.match(source, /localStorage\.setItem\('athari-book-zoom'/);
});

test('book reader provides keyboard navigation and zoom without hijacking form controls', () => {
  assert.match(source, /window\.addEventListener\('keydown'/);
  assert.match(source, /isContentEditable/);
  assert.match(source, /event\.key==='ArrowLeft'/);
  assert.match(source, /event\.key==='ArrowRight'/);
  assert.match(source, /event\.key==='\+'/);
});

test('book reader keeps direct access to the original PDF', () => {
  assert.match(source, /href=\{src\} target="_blank" rel="noopener noreferrer"/);
});
