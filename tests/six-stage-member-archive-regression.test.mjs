import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {validBirthDate,validPhone} from '../apps/public/lib/member-validation.mjs';
const read=p=>readFileSync(new URL('../'+p,import.meta.url),'utf8');
test('registration accepts valid phone numbers rather than literal backslashes',()=>{
 for(const phone of ['01011439841','+201011439841',' 01011439841 '])assert.equal(validPhone(phone),true);
 for(const phone of ['123','++201011439841','\\+201011439841','abc1234567','1234567890123456'])assert.equal(validPhone(phone),false);
});
test('registration rejects impossible, future and current birth dates',()=>{
 for(const date of ['2000-02-29','1990-12-01'])assert.equal(validBirthDate(date,'2026-12-16'),true);
 for(const date of ['2023-02-29','2026-12-16','2027-01-01','0000-01-01','2020-04-31','20/01/2000','\\d'])assert.equal(validBirthDate(date,'2026-12-16'),false);
});
test('geography lookup shares pagination and manual fallback in registration and account',()=>{
 const api=read('apps/public/app/api/geography/route.ts'),ui=read('apps/public/app/register/geo-fields.tsx');
 assert.match(api,/\.eq\('country_code',country\)/);
 assert.match(api,/\.eq\('admin_area_id',area!\)/);
 assert.match(api,/\.range\(offset,offset\+pageSize\)/);
 assert.match(ui,/AbortController/);
 assert.match(ui,/while\(offset!==null\)/);
 assert.match(ui,/غير موجودة – إدخال يدوي/);
});
test('guest homepage uses public archive searches without requiring an account',()=>{
 const home=read('apps/public/app/page.tsx');
 const archive=read('apps/public/lib/archive.ts');
 assert.match(home,/identityArt\(\),categories\(\),liveSetting\(\)/);
 assert.match(home,/SECTIONS\.map\(s=>list\(/);
 assert.match(home,/await db\.from\('content_views'\)/);
 assert.match(home,/تصفح المحتوى العام متاح دون تسجيل/);
 assert.match(archive,/function archive\(\)\{return supabase\(\);\}/);
 assert.match(archive,/c\.rpc\('archive_search'/);
 assert.doesNotMatch(home,/requireMember|requireAccount|serviceRole/i);
});
test('database archive patch restores all references without public content leakage',()=>{
 const sql=read('supabase/migrations/20261216001300_archive_access_restore.sql');
 for(const text of ['scholar_profile','site_identity','t.pdf_asset_id','t.audio_asset_id','scientific_series','course_lessons','searchable_text','content_tags','display_order','member_archive_access()'])assert.ok(sql.includes(text),text);
 assert.match(sql,/grant execute on function public.archive_asset\(uuid\) to anon,authenticated/);
 assert.match(sql,/revoke all on function public.archive_search\(text,text,uuid,boolean,integer,integer\) from public,anon/);
});
test('profile trigger avoids invalid metadata breaking auth user creation, and does not overwrite existing profiles',()=>{
 const sql=read('supabase/migrations/20261216001200_profile_access_hardening.sql');
 assert.match(sql,/exception when datetime_field_overflow or invalid_datetime_format/);
 assert.match(sql,/on conflict\(id\) do nothing/);
 assert.match(sql,/as restrictive for select to authenticated/);
 assert.match(sql,/member_profile_complete\(\)/);
});
