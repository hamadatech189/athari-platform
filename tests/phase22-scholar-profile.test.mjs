import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';

const read=path=>readFile(new URL('../'+path,import.meta.url),'utf8');

test('public scholar profile is read only from the public site setting and validates portrait media type',async()=>{
 const identity=await read('apps/public/lib/identity.ts');
 assert.match(identity,/key','scholar_profile'\)\.eq\('is_public',true\)/);
 assert.match(identity,/portrait\?\.mime_type\.startsWith\('image\/'\)/);
});

test('homepage always renders a scholar introduction, even before biography data is entered',async()=>{
 const page=await read('apps/public/app/page.tsx');
 assert.match(page,/scholarProfileArt/);
 assert.match(page,/scholar\.short_bio\|\|scholar\.biography\|\|scholar\.portrait/);
 assert.match(page,/home-scholar-title/);
 assert.match(page,/نبذة تعريفية موسعة/);
});

test('owner settings provide a complete editable scholar profile and image picker',async()=>{
 const page=await read('apps/admin/app/(manage)/[section]/page.tsx');
 const actions=await read('apps/admin/app/(manage)/actions.ts');
 assert.match(page,/saveScholarProfile/);
 assert.match(page,/key','scholar_profile'/);
 assert.match(page,/FilePicker field="portrait_id"/);
 assert.match(actions,/export async function saveScholarProfile/);
 assert.match(actions,/requireOwner\(\)/);
 assert.match(actions,/\['image\/jpeg','image\/png','image\/webp'\]\.includes\(data\.mime_type\)/);
 assert.match(actions,/data\.status!=='Ready'/);
 assert.match(actions,/is_public:true/);
});

test('scholar profile form has responsive styling and a visible save confirmation',async()=>{
 const css=await read('apps/public/app/globals.css');
 const notice=await read('apps/admin/app/(manage)/content-list.tsx');
 assert.match(css,/\.home-scholar/);
 assert.match(css,/@media\(max-width:640px\)\{\.home-scholar/);
 assert.match(notice,/params\.scholar/);
});
