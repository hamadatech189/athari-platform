import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync,existsSync} from 'node:fs';
const read=path=>readFileSync(new URL('../'+path,import.meta.url),'utf8');

test('owner-only visual settings action validates palette and presentation choices',()=>{
 const action=read('apps/admin/app/(manage)/operations/actions.ts');
 assert.match(action,/export async function saveVisualTheme/);
 assert.match(action,/requireOwner/);
 assert.ok(action.includes('/^#[0-9a-fA-F]{6}$/'));
 assert.match(action,/announcement_style:z\.enum/);
 assert.match(action,/site_visual_theme/);
});

test('operations page exposes color, typography, radius and announcement style controls',()=>{
 const page=read('apps/admin/app/(manage)/operations/page.tsx');
 for(const field of ['primary','accent','surface','background','text','muted','font','radius','announcement_style']) assert.ok(page.includes(`name="${field}"`),field);
 assert.match(page,/saveVisualTheme/);
});

test('public theme reader validates stored colors and safely falls back to defaults',()=>{
 const identity=read('apps/public/lib/identity.ts');
 assert.match(identity,/export const visualTheme=cache/);
 assert.match(identity,/site_visual_theme/);
 assert.match(identity,/parseVisualTheme/);
 const theme=read('packages/shared/src/theme.mjs');
 assert.match(theme,/defaultVisualTheme/);
 assert.ok(theme.includes('/^#[0-9a-fA-F]{6}$/'));
});

test('public root layout applies theme tokens and presentation choices',()=>{
 const layout=read('apps/public/app/layout.tsx');
 assert.match(layout,/visualTheme/);
 const theme=read('packages/shared/src/theme.mjs');
 for(const token of ['--site-light-primary','--site-light-gold','--site-light-surface','--site-light-bg','--site-light-text','--site-light-muted','--radius']) assert.ok(theme.includes(token),token);
 assert.match(layout,/data-announcement-style/);
 const css=read('apps/public/app/globals.css');
 assert.match(css,/data-font="serif"/);
 assert.match(css,/data-radius="soft"/);
});

test('phase 09 preserves existing site identity and maintenance settings and adds no SQL migration',()=>{
 const page=read('apps/admin/app/(manage)/operations/page.tsx');
 const action=read('apps/admin/app/(manage)/operations/actions.ts');
 assert.match(page,/saveIdentity/);
 assert.match(page,/name="maintenance"/);
 assert.match(action,/export async function saveIdentity/);
 assert.equal(existsSync(new URL('../supabase/migrations/20261217000600_visual_theme.sql',import.meta.url)),false);
});
