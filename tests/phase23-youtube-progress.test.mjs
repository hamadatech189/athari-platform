import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
const read=p=>readFile(new URL('../'+p,import.meta.url),'utf8');

test('YouTube player is click-to-load and uses the privacy-enhanced embed API',async()=>{
 const players=await read('apps/public/app/players.tsx');
 assert.match(players,/https:\/\/www\.youtube-nocookie\.com\/embed/);
 assert.match(players,/iframe_api/);
 assert.match(players,/onClick=\{\(\)=>setActive\(true\)\}/);
 assert.match(players,/playsinline:'1'/);
 assert.match(players,/origin:window\.location\.origin/);
});

test('YouTube playback restores the newest local or account progress and saves periodically',async()=>{
 const players=await read('apps/public/app/players.tsx');
 assert.match(players,/athari-video-\$\{contentId\}/);
 assert.match(players,/\/api\/media-progress\?content_id=/);
 assert.match(players,/start:String\(local\)/);
 assert.match(players,/seekTo\(0,true\)/);
 assert.match(players,/setInterval\(\(\)=>save\(event\.target\),5000\)/);
 assert.match(players,/position_seconds:position,duration_seconds:duration/);
 assert.match(players,/save\(player,false,true\)/);
 assert.match(players,/ended\&\&!finished/);
 assert.match(players,/keepalive:true/);
});

test('YouTube playback passes the content UUID while respecting media progress RLS',async()=>{
 const detail=await read('apps/public/app/[section]/[slug]/page.tsx');
 const route=await read('apps/public/app/api/media-progress/route.ts');
 assert.match(detail,/YouTubePlayer id=\{media\.object_path\} title=\{item\.title\} contentId=\{item\.id\}/);
 assert.match(route,/audio','video','clip/);
 assert.doesNotMatch(route,/audio','video','clip','fatwa/);
});

test('YouTube player includes an external fallback and accessible status text',async()=>{
 const players=await read('apps/public/app/players.tsx');
 assert.match(players,/فتح على YouTube إذا تعذر التشغيل/);
 assert.match(players,/aria-live="polite"/);
});
