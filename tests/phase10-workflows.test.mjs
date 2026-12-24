import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
const read=p=>readFileSync(new URL('../'+p,import.meta.url),'utf8');
test('web push subscription is session-bound and same-origin protected',()=>{
 const api=read('apps/public/app/api/push-subscription/route.ts');
 assert.match(api,/auth\.getUser\(\)/);assert.match(api,/sameOrigin/);assert.match(api,/push_subscriptions/);
 assert.match(api,/push\.services\.mozilla\.com/);assert.match(api,/fcm\.googleapis\.com/);
});
test('web push delivery runs in a permission-checked edge function',()=>{
 const edge=read('supabase/functions/send-web-push/index.ts');
 assert.match(edge,/auth\.getUser\(\)/);assert.match(edge,/webpush_admin_authorized/);
 assert.match(edge,/webpush\.sendNotification/);assert.match(edge,/VAPID_PRIVATE_KEY/);
 assert.match(edge,/origin!==siteOrigin/);assert.match(edge,/offset\+=40/);assert.match(edge,/raw.length>2048/);
 assert.match(read('apps/public/public/sw.js'),/notificationclick/);assert.match(read('apps/public/public/sw.js'),/athari-192.png/);
});
test('fatwa publishing is transactional and creates public archive records',()=>{
 const sql=read('supabase/migrations/20261216000500_fatwa_publication.sql');
 assert.match(sql,/publish_fatwa_submission/);assert.match(sql,/insert into public\.content_items/);
 assert.match(sql,/insert into public\.fatwas/);assert.match(sql,/published_content_id=content_id/);
});
test('geographic seed is idempotent and includes Qena and Dishna',()=>{
 const sql=read('supabase/migrations/20261216000600_geographic_seed.sql');
 assert.match(sql,/on conflict\(country_code,name_ar\) do nothing/);
 assert.match(sql,/\('EG','قنا','دشنا','city'\)/);
 assert.match(sql,/\('SA','الرياض'/);assert.match(sql,/\('KW','العاصمة'/);
});
test('registration form reads normalized administrative areas and localities',()=>{
 const page=read('apps/public/app/register/page.tsx');
 const component=read('apps/public/app/register/geo-fields.tsx');
 assert.match(page,/<GeoFields\b/);assert.match(component,/fetch\('\/api\/geography\?/);
 const geography=read('apps/public/app/api/geography/route.ts');
 assert.match(geography,/geo_admin_areas/);assert.match(geography,/geo_localities/);
 assert.match(component,/name="country_code"/);assert.match(component,/name="administrative_area"/);assert.match(component,/name="locality"/);
});

test('automatic push queue is created from in-app notification events and service-role protected',()=>{
 const sql=read('supabase/migrations/20261216000700_automatic_push_queue.sql');
 assert.match(sql,/after insert on public\.user_notifications/i);
 assert.match(sql,/push_delivery_queue/);assert.match(sql,/for update skip locked/i);
 assert.match(sql,/auth\.role\(\)<>'service_role'/i);
 assert.match(sql,/attempts<8/);
 const worker=read('supabase/functions/dispatch-web-push-queue/index.ts');
 assert.match(worker,/PUSH_QUEUE_CRON_SECRET/);assert.match(worker,/SUPABASE_SERVICE_ROLE_KEY/);
 assert.match(worker,/webpush\.sendNotification/);assert.match(worker,/claim_push_delivery_jobs/);
});
