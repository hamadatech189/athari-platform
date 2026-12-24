import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync,existsSync} from 'node:fs';

const root=new URL('../',import.meta.url);
const read=(path)=>readFileSync(new URL(path,root),'utf8');
const migration=read('supabase/migrations/20261214001400_books_transcripts.sql');
const editor=read('apps/admin/app/(manage)/content/[id]/page.tsx');
const actions=read('apps/admin/app/(manage)/actions.ts');
const publicDetail=read('apps/public/app/[section]/[slug]/page.tsx');
const reader=read('apps/public/app/book-reader.tsx');
const archive=read('apps/public/lib/archive.ts');

test('Phase 10 migration is additive and preserves existing book/transcript rows',()=>{
  assert.match(migration,/alter table public\.books\s+add column if not exists/i);
  assert.match(migration,/alter table public\.transcripts\s+add column if not exists/i);
  assert.doesNotMatch(migration,/\b(drop table|truncate|delete from public\.(books|transcripts))\b/i);
  assert.match(migration,/create table if not exists public\.reading_progress/i);
  assert.match(migration,/create table if not exists public\.content_relations/i);
});

test('Phase 10 seeds the five required top-level book classifications',()=>{
  for(const slug of ['books-tawhid-aqidah','books-fiqh-usul','books-hadith-uloom','books-tazkiyah-suluk','books-firaq-milal-nihal'])assert.ok(migration.includes(slug));
});

test('book and transcript write RPCs enforce kind-specific permissions',()=>{
  assert.match(migration,/admin_has_permission\('content\.manage\.book'\)/);
  assert.match(migration,/admin_has_permission\('content\.manage\.transcript'\)/);
  assert.match(migration,/Invalid transcript PDF/);
  assert.match(migration,/Invalid transcript audio/);
});

test('book editor exposes bibliographic data, text search and curated related materials',()=>{
  for(const field of ['author','editor','publisher','page_count','issued_on','source','rights_note','searchable_text','display_order','related_content_ids'])assert.ok(editor.includes(field));
  assert.match(actions,/admin_save_book_metadata/);
});

test('transcript editor supports lesson, series, PDF, audio and timestamped paragraphs',()=>{
  for(const field of ['related_content_id','related_series_id','related_episode_id','pdf_asset_id','audio_asset_id','timed_segments_text'])assert.ok(editor.includes(field));
  assert.match(actions,/parseTimedSegments/);
  assert.match(actions,/admin_save_transcript_extras/);
});

test('public book and transcript pages use the separate content routes',()=>{
  assert.match(archive,/books:\{title:'الكتب',kind:'book'\}/);
  assert.match(publicDetail,/BookReader/);
  assert.match(publicDetail,/<Transcript\s+body=\{String\(d\.body \?\? ''\)\}/);
  assert.match(publicDetail,/content_relations/);
});

test('PDF reader saves local progress and attempts authenticated account sync',()=>{
  assert.match(reader,/athari-book-progress:/);
  assert.match(reader,/api\/reading-progress/);
  assert.match(reader,/requestFullscreen/);
  assert.match(reader,/search=/);
});

test('reading progress API route exists and validates the book identifier and page number',()=>{
  const route='apps/public/app/api/reading-progress/route.ts';
  assert.ok(existsSync(new URL(route,root)));
  const source=read(route);
  assert.match(source,/auth\.getUser/);
  assert.match(source,/Number\(body\.page_number\)>100000/);
});
