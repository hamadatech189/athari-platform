import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {join} from 'node:path';
const root=process.cwd();
const read=p=>readFileSync(join(root,p),'utf8');

test('phase 14 adds opt-in private in-app notifications with RLS',()=>{
 const sql=read('supabase/migrations/20261214001600_media_notifications_settings.sql');
 for(const value of ['notification_preferences','user_notifications','enable row level security','read_own_notifications','update_own_notification_preferences','notify_published_content','notify_published_series','notify_live_stream_start'])assert.ok(sql.toLowerCase().includes(value.toLowerCase()),`missing ${value}`);
 assert.match(sql,/default false/i);
 assert.match(sql,/unique\(user_id,event_key\)/i);
});

test('phase 14 media usage report is permission-gated and read-only',()=>{
 const sql=read('supabase/migrations/20261214001600_media_notifications_settings.sql');
 assert.match(sql,/function public\.admin_media_usage\(p_assets uuid\[\]\)/i);
 assert.match(sql,/admin_has_permission\('media\.manage'\)/i);
 assert.match(sql,/returns table\(asset_id uuid,reference_type text,reference_id uuid,title text,href text\)/i);
});

test('phase 14 provides multi-upload, media previews and usage references',()=>{
 const page=read('apps/admin/app/(manage)/[section]/page.tsx');
 const uploader=read('apps/admin/app/(manage)/media-bulk-upload.tsx');
 assert.match(page,/MediaBulkUpload/);
 assert.match(page,/admin_media_usage/);
 assert.match(page,/createSignedUrl/);
 assert.match(uploader,/multiple/);
 assert.match(uploader,/optimizeImage/);
});

test('phase 14 notifications are user-owned and registration settings are enforced server-side',()=>{
 const page=read('apps/public/app/notifications/page.tsx');
 const actions=read('apps/public/app/notifications/actions.ts');
 const register=read('apps/public/app/auth-actions.ts');
 const settings=read('apps/admin/app/(manage)/actions.ts');
 assert.match(page,/user_notifications/);
 assert.match(page,/notification_preferences/);
 assert.match(actions,/eq\('user_id',user\.id\)/);
 assert.match(register,/registration_settings/);
 assert.match(settings,/savePlatformSettings/);
});
