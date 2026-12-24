import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const read=p=>readFileSync(new URL('../'+p,import.meta.url),'utf8');
test('registration offers all 57 OIC member-country choices from one shared source',()=>{
 const countries=read('apps/public/lib/islamic-countries.ts');
 const codes=[...countries.matchAll(/\['([A-Z]{2})','[^']+','\+\d+'\]/g)].map(x=>x[1]);
 assert.equal(codes.length,57);
 assert.equal(new Set(codes).size,57);
 const register=read('apps/public/app/register/page.tsx');
 assert.match(register,/ISLAMIC_COUNTRIES\.map/);
});
test('country lookup migration synchronizes all missing registration countries idempotently',()=>{
 const sql=read('supabase/migrations/20261216001100_registration_country_sync.sql');
 for(const code of ['BJ','CI','CM','GA','GY','MZ']) assert.ok(sql.includes(`('${code}'`),code);
 assert.match(sql,/on conflict\(code\) do update/i);
});
test('profile editor reuses the cascading country, area and locality selector',()=>{
 const page=read('apps/public/app/account/page.tsx');
 const geo=read('apps/public/app/register/geo-fields.tsx');
 assert.match(page,/GeoFields/);
 assert.match(page,/initialCountry=/);
 assert.match(page,/initialAreaName=/);
 assert.match(geo,/availableAreas=useMemo/);
 assert.match(geo,/availableLocalities=useMemo/);
 assert.match(geo,/name="administrative_area"/);
 assert.match(geo,/name="locality"/);
});
test('server validates country code and name on registration and profile updates',()=>{
 const actions=read('apps/public/app/auth-actions.ts');
 assert.match(read('apps/public/lib/member-profile.ts'),/function isSupportedCountry/);
 assert.match(actions,/!isSupportedCountry\(v\.data\.country_code,v\.data\.country_name\)/);
 assert.equal((actions.match(/!isSupportedCountry\(v\.data\.country_code,v\.data\.country_name\)/g)||[]).length,2);
});
test('Google OAuth users are directed to complete required profile data',()=>{
 const callback=read('apps/public/app/auth/callback/route.ts');
 assert.match(callback,/mode/);
 assert.match(callback,/complete/);
 assert.match(callback,/\/account\?complete=1/);
 const account=read('apps/public/app/account/page.tsx');
 assert.match(account,/q\.complete/);
});
test('login and registration expose the Google button with visible brand mark and recovery link',()=>{
 const login=read('apps/public/app/login/page.tsx');
 const register=read('apps/public/app/register/page.tsx');
 for(const page of [login,register]){assert.match(page,/<form[^>]*action=\{oauth\}[^>]*>[\s\S]*?<button[^>]*name="provider"[^>]*value="google"[^>]*>[\s\S]*?<GoogleIcon\s*\/>[\s\S]*?Google[\s\S]*?<\/button>/);assert.match(page,/function GoogleIcon\(\)[\s\S]*?<svg[^>]*>[\s\S]*?<path[^>]*fill=/);}assert.match(login,/\/forgot-password/);
});
test('admin MFA gate remains enforced by the admin access helper',()=>{
 const access=read('apps/admin/lib/access.ts');
 assert.match(access,/claims\?\.aal!=='aal2'/);
 assert.match(access,/redirect\('\/mfa'\)/);
});

test('stage 1 database acceptance check is read-only and verifies the country/profile baseline',()=>{
 const sql=read('supabase/checks/phase20_registration_acceptance.sql');
 assert.match(sql,/country_count<>57/);
 assert.match(sql,/required_columns/);
 assert.match(sql,/geo_admin_areas_read/);
 assert.match(sql,/geo_localities_read/);
 assert.doesNotMatch(sql,/\\b(insert into|update public\\.|delete from|drop table|truncate)\\b/i);
});

test('geographic selector derives area collections before selected-area lookup',()=>{
 const geo=read('apps/public/app/register/geo-fields.tsx');
 assert.ok(geo.indexOf('const availableAreas=')<geo.indexOf('const selectedArea='));
});
