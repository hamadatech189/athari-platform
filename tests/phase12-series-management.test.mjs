import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

const root = new URL('../', import.meta.url);
const actions = await readFile(new URL('apps/admin/app/(manage)/actions.ts', root), 'utf8');
const page = await readFile(new URL('apps/admin/app/(manage)/[section]/page.tsx', root), 'utf8');
const notices = await readFile(new URL('apps/admin/app/(manage)/content-list.tsx', root), 'utf8');

test('series episode actions require the series permission', () => {
  for (const name of ['updateEpisode', 'unlinkEpisodeContent', 'deleteEpisode']) {
    const start = actions.indexOf(`export async function ${name}`);
    assert.notEqual(start, -1, `${name} action exists`);
    const body = actions.slice(start, actions.indexOf('\n}', start) + 2);
    assert.match(body, /requirePermission\('series\.manage'\)/);
  }
});

test('episode edits validate title and positive bounded position', () => {
  const start = actions.indexOf('export async function updateEpisode');
  const body = actions.slice(start, actions.indexOf('\n}', start) + 2);
  assert.match(body, /z\.string\(\)\.min\(1\)\.max\(500\)/);
  assert.match(body, /z\.coerce\.number\(\)\.int\(\)\.positive\(\)\.max\(100000\)/);
  assert.match(body, /from\('series_episodes'\)\.update\(\{title,position\}\)/);
});

test('episode deletion requires confirmation and refuses linked episodes', () => {
  const start = actions.indexOf('export async function deleteEpisode');
  const body = actions.slice(start, actions.indexOf('\n}', start) + 2);
  assert.match(body, /val\(f,'confirm'\)!=='نعم'/);
  assert.match(body, /from\('episode_content'\)\.select\('content_id'\)/);
  assert.match(body, /if\(linked\.data\?\.length\)return fail\('\/series','Episode has linked content'\)/);
  assert.match(body, /from\('series_episodes'\)\.delete\(\)/);
});

test('series page exposes edit, unlink and safe delete controls', () => {
  assert.match(page, /action=\{updateEpisode\}/);
  assert.match(page, /action=\{unlinkEpisodeContent\}/);
  assert.match(page, /action=\{deleteEpisode\}/);
  assert.match(page, /episodeLinks\.length===0/);
});

test('series action errors have clear Arabic messages', () => {
  assert.match(actions, /message\.includes\('Episode has linked content'\)\?'linked'/);
  assert.match(notices, /linked:'افصل المواد المرتبطة بهذه الحلقة أولًا قبل حذفها\.'/);
  assert.match(notices, /confirm:'اكتب نعم لتأكيد الحذف\.'/);
});
