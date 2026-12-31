import assert from 'node:assert/strict';
import {pathToFileURL} from 'node:url';
import {mkdirSync} from 'node:fs';
const qa=process.env.ATHARI_QA_TOOLS;
if(!qa)throw Error('ATHARI_QA_TOOLS required');
const {chromium}=await import(pathToFileURL(qa+'/node_modules/playwright-core/index.mjs').href);
const {default:packaged}=await import(pathToFileURL(qa+'/node_modules/@sparticuz/chromium/build/index.js').href);
const browser=await chromium.launch({executablePath:await packaged.executablePath(),args:packaged.args,headless:true});
const out=process.env.ATHARI_QA_OUTPUT??'/tmp/athari-browser-check';mkdirSync(out,{recursive:true});
const pub='http://localhost:3000',admin='http://localhost:3001';
const routes=['/','/about','/books','/lessons','/clips','/fatwas','/search','/login','/register','/forgot-password','/privacy','/terms','/contact','/copyright','/missing-route-qa'];
const warnings=[],pageErrors=[],overflows=[];let visits=0;
const track=page=>{page.on('pageerror',e=>pageErrors.push(String(e.message).slice(0,300)));page.on('console',msg=>{const t=msg.text();if(/Content Security Policy|violates.*directive|Refused to execute|Refused to load the script/i.test(t))warnings.push(t.slice(0,250));});};
async function measure(page,label){
 await page.locator('body').waitFor();await page.evaluate(()=>document.fonts.ready);
 const size=await page.evaluate(()=>({client:document.documentElement.clientWidth,scroll:document.documentElement.scrollWidth}));
 if(size.scroll>size.client+2)overflows.push({label,...size});
 visits++;
}
for(const width of [320,390,768,1440]){
 const ctx=await browser.newContext({viewport:{width,height:900},colorScheme:'light'});const page=await ctx.newPage();track(page);
 for(const route of routes){const resp=await page.goto(pub+route,{waitUntil:'domcontentloaded',timeout:30000});assert.equal(resp.status(),route.includes('missing-route')?404:200,[width,route]);await measure(page,width+route);if([390,1440].includes(width)&&['/','/login','/register'].includes(route))await page.screenshot({path:out+'/public-'+width+'-'+(route==='/'?'home':route.slice(1))+'.png',fullPage:false});}
 const resp=await page.goto(admin+'/sign-in',{waitUntil:'domcontentloaded'});assert.equal(resp.status(),200);await measure(page,width+'admin-login');if([390,1440].includes(width))await page.screenshot({path:out+'/admin-'+width+'-login.png'});
 await ctx.close();
}
const ctx=await browser.newContext({viewport:{width:1440,height:900},colorScheme:'light'}),p=await ctx.newPage();track(p);
await p.goto(pub+'/');await p.locator('.theme-button').first().click();await p.waitForFunction(()=>document.documentElement.dataset.theme==='dark');await measure(p,'public-dark');await p.screenshot({path:out+'/public-dark.png'});await p.locator('.theme-button').first().click();await p.waitForFunction(()=>document.documentElement.dataset.theme==='light');
await p.goto(pub+'/login');await p.locator('input[name=email]').fill('alice@example.test');await p.locator('input[name=password]').fill('wrong');
await p.locator('form.auth-login-form button[type=submit]').click();await p.waitForURL(/error=1/);
await p.locator('input[name=email]').fill('alice@example.test');await p.locator('input[name=password]').fill('FixtureOnly2026!');
await p.locator('form.auth-login-form button[type=submit]').click();await p.waitForURL(u=>u.pathname!=='/login',{timeout:15000});
await p.goto(pub+'/account');await measure(p,'public-account');assert.match(await p.locator('body').innerText(),/طالب الاختبار الأول|مكتبتك ومتابعتك العلمية/);
await p.screenshot({path:out+'/public-account.png'});
await p.goto(admin+'/secure-panel');assert.match(p.url(),/\/sign-in|\/denied/);
await p.goto(admin+'/sign-in');await p.locator('input[name=email]').fill('owner@example.test');await p.locator('input[name=password]').fill('FixtureOnly2026!');
await p.locator('form button[type=submit]').first().click();
await p.waitForURL(/\/secure-panel/,{timeout:15000});await measure(p,'owner-dashboard');await p.screenshot({path:out+'/owner-dashboard.png'});
await p.locator('.theme-button').first().click();await p.waitForFunction(()=>document.documentElement.dataset.theme==='dark');await measure(p,'admin-dark');await p.screenshot({path:out+'/admin-dark.png'});await p.locator('.theme-button').first().click();await p.waitForFunction(()=>document.documentElement.dataset.theme==='light');
await p.goto(admin+'/users');await measure(p,'owner-users');assert.match(await p.locator('body').innerText(),/طالب الاختبار الأول/);
await p.locator('input[name=q]').fill('alice');await p.getByRole('button',{name:'بحث',exact:true}).click();await p.waitForURL(/q=alice/);assert.match(await p.locator('body').innerText(),/طالب الاختبار الأول/);assert.doesNotMatch(await p.locator('body').innerText(),/طالب الاختبار الثاني/);
await p.getByRole('link',{name:'عرض وإدارة'}).first().click();await p.waitForURL(/student=/);assert.match(await p.locator('body').innerText(),/حفظ الدور والحالة/);
for(const width of [390,768,1440]){await p.setViewportSize({width,height:900});await measure(p,'owner-users-'+width);if(width!==768)await p.screenshot({path:out+'/owner-users-'+width+'.png'});}
await p.goto(admin+'/secure-panel');await p.setViewportSize({width:390,height:900});await measure(p,'owner-dashboard-mobile');await p.screenshot({path:out+'/owner-dashboard-mobile.png'});
await p.getByRole('button',{name:'فتح قائمة الإدارة'}).click();assert.equal(await p.getByRole('button',{name:'إغلاق القائمة'}).isVisible(),true);await p.getByRole('button',{name:'إغلاق القائمة'}).click();
await ctx.close();await browser.close();
console.log(JSON.stringify({visits,overflows,pageErrors,warnings},null,2));assert.deepEqual(overflows,[]);assert.deepEqual(pageErrors,[]);assert.deepEqual(warnings,[]);
