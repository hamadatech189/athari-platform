import {readFileSync,existsSync} from 'node:fs';
import assert from 'node:assert/strict';
import test from 'node:test';
const read=p=>readFileSync(p,'utf8');
test('homepage displays the bundled Sheikh portrait and cannot substitute the site logo',()=>{
 const home=read('apps/public/app/page.tsx');
 assert.match(home,/<ScholarPortrait src="\/sheikh-imam-home\.webp" alt="صورة الشيخ إمام بن علي الأثري"/);
 assert.ok(existsSync('apps/public/public/sheikh-imam-home.webp'));
 assert.doesNotMatch(home,/scholar\.portrait\|\|branding\.hero/);
});
test('both apps share properly licensed local Thuluth and Tajawal fonts',()=>{
 const css=read('packages/shared/src/heritage-edition.css');
 for(const name of ['LaylaThuluthRegular.ttf','Tajawal-Regular.ttf','Tajawal-Bold.ttf']) assert.ok(existsSync('packages/shared/src/fonts/'+name));
 assert.match(css,/font-family:"Athari Thuluth";src:url\("\.\/fonts\/LaylaThuluthRegular\.ttf"\)/);
 assert.match(read('packages/shared/src/fonts/LaylaThuluth-OFL.txt'),/SIL OPEN FONT LICENSE Version 1\.1/);
 assert.match(read('packages/shared/src/fonts/Tajawal-OFL.txt'),/SIL OPEN FONT LICENSE Version 1\.1/);
 for(const app of ['public','admin']) assert.match(read('apps/'+app+'/app/layout.tsx'),/heritage-edition\.css/);
});
