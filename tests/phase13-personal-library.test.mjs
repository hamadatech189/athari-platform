import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync,existsSync} from 'node:fs';

const root=new URL('../',import.meta.url);
const read=(path)=>readFileSync(new URL(path,root),'utf8');
const migration=read('supabase/migrations/20261214001500_personal_library_search.sql');
const library=read('apps/public/app/library/page.tsx');
const workspace=read('apps/public/app/library-workspace.tsx');
const mediaRoute=read('apps/public/app/api/media-progress/route.ts');
const listsRoute=read('apps/public/app/api/library-lists/route.ts');
const itemRoute=read('apps/public/app/api/library-lists/[id]/items/route.ts');
const audio=read('apps/public/app/experience-client.tsx');
const video=read('apps/public/app/players.tsx');
const archive=read('apps/public/lib/archive.ts');

test('Phase 13 migration adds private library features without deleting existing data',()=>{
  assert.match(migration,/create table if not exists public\.media_progress/i);
  assert.match(migration,/create table if not exists public\.library_lists/i);
  assert.match(migration,/create table if not exists public\.library_list_items/i);
  assert.match(migration,/enable row level security/i);
  assert.doesNotMatch(migration,/\b(drop table|truncate|delete from public\.(favorites|reading_progress|content_items))\b/i);
});

test('media progress is restricted to the signed-in owner and published media',()=>{
  assert.match(migration,/user_id=auth\.uid\(\)/);
  assert.match(migration,/c\.kind in \('audio','video','clip'\)/);
  assert.match(mediaRoute,/auth\.getUser/);
  assert.match(mediaRoute,/sameOrigin/);
  assert.match(mediaRoute,/position>86400/);
  assert.match(mediaRoute,/status','Published'/);
});

test('custom library lists are private, bounded and protected by RLS',()=>{
  assert.match(migration,/create policy own_library_lists/i);
  assert.match(migration,/create policy own_library_list_items_insert/i);
  assert.match(migration,/item_count>=100/);
  assert.match(migration,/list_count>=50/);
  assert.match(migration,/length\(trim\(name\)\) between 1 and 80/);
  assert.match(listsRoute,/auth\.getUser/);
  assert.match(listsRoute,/count\?\?0\)>=50/);
  assert.match(itemRoute,/auth\.getUser/);
  assert.match(itemRoute,/status','Published'/);
});

test('personal library exposes reading progress, private lists and media resume',()=>{
  assert.match(library,/reading_progress/);
  assert.match(library,/LibraryWorkspace/);
  assert.match(workspace,/قوائمك المخصصة/);
  assert.match(workspace,/استكمال الاستماع والمشاهدة/);
  assert.match(workspace,/library-lists/);
  assert.match(workspace,/media-progress/);
  assert.match(audio,/api\/media-progress/);
  assert.match(video,/api\/media-progress/);
});

test('unified search covers transcript body and searchable book metadata with relevance fallback',()=>{
  assert.match(migration,/t\.body/);
  assert.match(migration,/b\.searchable_text/);
  assert.match(migration,/broad_query/);
  assert.match(archive,/archive_search/);
});

test('phase 13 SQL acceptance script is delivered',()=>{
  const path='supabase/checks/phase13_personal_library_acceptance.sql';
  assert.ok(existsSync(new URL(path,root)));
  assert.match(read(path),/PHASE_13_PERSONAL_LIBRARY_CHECKS_PASSED/);
});
