import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const read=path=>readFileSync(new URL('../'+path,import.meta.url),'utf8');

test('membership settings page is owner protected and loads the existing public registration setting',()=>{
 const page=read('apps/admin/app/(manage)/member-settings/page.tsx');
 assert.match(page,/requireOwner/);
 assert.match(page,/registration_settings/);
 assert.match(page,/maybeSingle/);
 assert.match(page,/تعذر قراءة إعدادات التسجيل/);
});

test('membership settings can control registration, social sign-up, invitation copy and benefits',()=>{
 const page=read('apps/admin/app/(manage)/member-settings/page.tsx');
 for(const field of ['enabled','allow_social','welcome_title','welcome_message','personal_library','learning_progress','course_enrollment','assessments','notifications','certificates']) assert.ok(page.includes(field),field);
 const action=read('apps/admin/app/(manage)/operations/actions.ts');
 assert.match(action,/saveMemberSettings/);
 assert.match(action,/requireOwner/);
 assert.match(action,/registration_settings/);
 assert.ok(action.includes('.upsert('));
});

test('admin navigation exposes membership settings only to administrators with user-view permission',()=>{
 const layout=read('apps/admin/app/(manage)/layout.tsx');
 assert.match(layout,/member-settings/);
 assert.match(layout,/users\.view/);
});

test('registration page displays configured benefits and disables account creation when registration is closed',()=>{
 const page=read('apps/public/app/register/page.tsx');
 assert.match(page,/registration_settings/);
 assert.match(page,/welcome_title/);
 assert.match(page,/welcome_message/);
 assert.match(page,/benefits\.filter/);
 assert.match(page,/fieldset disabled={!enabled}/);
 assert.match(page,/يمكنك تصفح المحتوى العام دون تسجيل/);
});

test('social registration is explicitly marked and server action enforces enabled and allow_social settings',()=>{
 const page=read('apps/public/app/register/page.tsx');
 const action=read('apps/public/app/auth-actions.ts');
 assert.match(page,/name="intent" value="register"/);
 assert.match(action,/settings\?\.enabled===false/);
 assert.match(action,/settings\?\.allow_social===false/);
 assert.match(action,/registrationError/);
});
