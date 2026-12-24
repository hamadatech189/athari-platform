import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const source=readFileSync(new URL('../apps/public/app/players.tsx',import.meta.url),'utf8');
test('audio player remembers playback speed and volume without requiring an account',()=>{
  assert.match(source,/athari-audio-speed/);
  assert.match(source,/athari-audio-volume/);
  assert.match(source,/localStorage\.getItem/);
  assert.match(source,/localStorage\.setItem/);
});
test('audio player exposes accessible speed and volume controls and skip actions',()=>{
  assert.match(source,/aria-label="سرعة التشغيل"/);
  assert.match(source,/aria-label="مستوى الصوت"/);
  assert.match(source,/type="range"/);
  assert.match(source,/skip\(-15\)/);
  assert.match(source,/skip\(15\)/);
});
test('audio player reports media loading errors accessibly',()=>{
  assert.match(source,/onError=\{\(\)=>setStatus/);
  assert.match(source,/aria-live="polite"/);
});
