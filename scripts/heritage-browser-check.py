"""Isolated local QA only. Start integrated-browser-fixture.mjs with ATHARI_TEST_AUTH=1
and run both applications against it; no real accounts or mail are accessed."""
import os
if os.environ.get("ATHARI_TEST_AUTH") != "1":
    raise RuntimeError("Only run against the isolated fixture with ATHARI_TEST_AUTH=1")
from playwright.sync_api import sync_playwright
from pathlib import Path
out=Path(os.environ.get('ATHARI_QA_OUTPUT','/tmp/athari-v3-qa'));out.mkdir(exist_ok=True)
pub='http://localhost:3000';adm='http://localhost:3001'
errors=[];warnings=[];overflows=[];visits=0;routeFailures=[]
def observe(page):
 page.on('pageerror',lambda e:errors.append(str(e)))
 page.on('console',lambda m:warnings.append(m.text) if 'Content Security Policy' in m.text or 'violates the following' in m.text else None)
def measure(p,label):
 global visits
 p.evaluate('document.fonts.ready')
 size=p.evaluate('({w:document.documentElement.clientWidth,s:document.documentElement.scrollWidth})')
 if size['s']>size['w']+2:overflows.append((label,size))
 visits+=1
def screenshot(p,name):
 p.wait_for_timeout(350);p.screenshot(path=str(out/(name+'.png')))
with sync_playwright() as w:
 b=w.chromium.launch(executable_path=os.environ.get('ATHARI_CHROMIUM','/tmp/chromium'),headless=True,args=['--no-sandbox','--disable-dev-shm-usage','--no-zygote'])
 for width in [320,390,768,1024,1440]:
  c=b.new_context(viewport={'width':width,'height':900},color_scheme='light',service_workers='block');p=c.new_page();observe(p)
  for route in ['/','/about','/books','/lessons','/lessons?type=video','/clips','/fatwas','/search','/login','/register','/forgot-password','/reset-password','/privacy','/terms','/copyright','/contact','/courses','/courses/fixture-course','/exams','/ask-fatwa','/ask-fatwa/track','/tasbeeh','/books/fixture-book','/audio/fixture-audio','/video/fixture-video','/transcripts/fixture-transcript','/articles/fixture-article','/clips/fixture-clip','/fatwas/fixture-fatwa']:
   rs=p.goto(pub+route,wait_until='domcontentloaded');assert rs.status==200,(route,rs.status)
   measure(p,str(width)+route)
   if width in [390,1440] and route not in ['/','/login']:screenshot(p,'public-'+str(width)+'-'+route[1:].replace('/','-').replace('?','-').replace('=','-'))
   if route=='/login' and width in [390,1440]:screenshot(p,'public-login-'+str(width))
   if route=='/':
    p.locator('.ath-home-portrait-image:visible').first.wait_for();p.wait_for_function("[...document.querySelectorAll('.ath-home-portrait-image')].some(i=>i.getBoundingClientRect().width>0&&i.naturalWidth>0)")
    assert p.evaluate("getComputedStyle(document.documentElement).getPropertyValue('--royal-display-font').trim().length>0")
    assert p.locator('footer a.ath-developer-credit').get_attribute('href')=='https://hamada-portfolio-c70.pages.dev/'
    if width in [390,1024,1440]:screenshot(p,'home-'+str(width))
  p.goto(adm+'/sign-in');measure(p,'admin-login-'+str(width))
  c.close()
 c=b.new_context(viewport={'width':1440,'height':900},color_scheme='light',service_workers='block');p=c.new_page();observe(p);p.goto(pub)
 p.get_by_role('button',name='إيقاف حركة الإعلان').click();assert p.locator('.heritage-news-expanded').is_visible()
 p.get_by_role('button',name='الإعلان التالي').click();assert 'رسالة اختبارية ثانية' in p.locator('.heritage-news-expanded').inner_text()
 p.get_by_role('button',name='إخفاء الإعلان').click();p.reload();assert 'رسالة اختبارية ثانية' not in p.locator('.heritage-news').inner_text()
 p.locator('.theme-button').first.click();p.wait_for_function("document.documentElement.dataset.theme==='dark'");screenshot(p,'home-dark');measure(p,'home-dark')
 p.goto(pub+'/forgot-password');p.locator('input[name=email]').fill('alice@example.test');p.get_by_role('button',name='إرسال رسالة الاستعادة').click();p.wait_for_url('**/forgot-password?sent=1',timeout=15000);assert 'رسالة تحتوي' in p.locator('body').inner_text();p.goto(adm+'/sign-in');assert p.get_by_role('link',name='نسيت كلمة المرور؟').is_visible();screenshot(p,'admin-login');p.locator('input[name=email]').fill('owner@example.test');p.locator('input[name=password]').fill('FixtureOnly2026!');p.locator('form button[type=submit]').first.click();p.wait_for_url('**/secure-panel',timeout=20000)
 screenshot(p,'admin-home');measure(p,'admin-home');assert p.locator('.royal-admin-footer a').get_attribute('href')=='https://hamada-portfolio-c70.pages.dev/'
 for width in [320,390,768,1024,1440]:
  p.set_viewport_size({'width':width,'height':900});measure(p,'admin-dashboard-'+str(width))
  if width in [390,1024]:screenshot(p,'admin-home-'+str(width))
 p.set_viewport_size({'width':390,'height':900});p.get_by_role('button',name='فتح قائمة الإدارة').click();assert p.get_by_role('button',name='إغلاق القائمة').is_visible();screenshot(p,'admin-menu-mobile');p.get_by_role('button',name='إغلاق القائمة').click()
 for width in [390,1440]:
  p.set_viewport_size({'width':width,'height':900})
  for route in ['/content','/audio','/video','/books','/transcripts','/series','/clips','/benefits','/fatwas','/media','/categories','/tags','/courses','/course-enrollments','/course-students','/education-reports','/assessments','/assessments/00000000-0000-4000-8000-000000000204','/certificates','/courses/00000000-0000-4000-8000-000000000201','/users','/member-settings','/rewards-settings','/reports','/admin-notifications','/announcements','/push-broadcast','/fatwa-inbox','/community','/live-events','/administrators','/roles','/audit-logs','/settings','/operations','/education-settings']:
   resp=p.goto(adm+route,wait_until='domcontentloaded')
   if resp.status!=200 or p.url.endswith('/denied') or p.locator('.edition-status').count():routeFailures.append((width,route,resp.status,p.url))
   measure(p,'admin-'+str(width)+route)
   screenshot(p,'admin-'+str(width)+'-'+route[1:])
 p.set_viewport_size({'width':1440,'height':900})
 p.goto(adm+'/announcements');measure(p,'announcement-admin');screenshot(p,'admin-ad')
 p.locator('#new-announcement input[name=title]').fill('إعلان تجريبي جديد - بيئة اختبار')
 p.locator('#new-announcement textarea[name=body]').fill('اختبار حفظ وعرض الشريط فقط')
 p.locator('#new-announcement input[name=target_url]').fill('/about')
 p.locator('#new-announcement input[name=display_order]').fill('-9')
 p.locator('#new-announcement button[type=submit]').click()
 p.wait_for_url('**/announcements?saved=1',timeout=15000)
 p.goto(pub,wait_until='networkidle');assert any('إعلان تجريبي جديد' in t for t in p.locator('.heritage-news:visible').all_inner_texts())
 p.goto(adm+'/announcements');r=p.locator('details').filter(has_text='إعلان تجريبي جديد - بيئة اختبار');r.locator('summary').click();r.locator('input[name=is_active]').uncheck();r.locator('button[type=submit]').click();p.wait_for_url('**/announcements?saved=1',timeout=15000);p.goto(pub,wait_until='networkidle');assert all('إعلان تجريبي جديد' not in t for t in p.locator('.heritage-news:visible').all_inner_texts())
 p.goto(adm+'/users');measure(p,'users');assert 'طالب الاختبار الأول' in p.locator('body').inner_text()
 p.locator('input[name=q]').fill('alice');p.get_by_role('button',name='بحث',exact=True).click();p.wait_for_url('**q=alice**');assert 'طالب الاختبار الثاني' not in p.locator('body').inner_text()
 p.goto(adm+'/secure-panel');p.locator('.theme-button').first.click();p.wait_for_function("document.documentElement.dataset.theme==='dark'");screenshot(p,'admin-dark');measure(p,'admin-dark')
 p.goto(pub+'/login');p.locator('input[name=email]').fill('alice@example.test');p.locator('input[name=password]').fill('FixtureOnly2026!');p.locator('form.auth-login-form button[type=submit]').click();p.wait_for_url(lambda u: '/login' not in u,timeout=15000)
 for width in [390,1440]:
  p.set_viewport_size({'width':width,'height':900})
  for route in ['/account','/library','/notifications','/achievements','/account/courses','/account/assessments','/account/certificates','/account/certificates/00000000-0000-4000-8000-000000000207','/courses/fixture-course/learn','/courses/fixture-course/learn/00000000-0000-4000-8000-000000000203','/account/assessments/00000000-0000-4000-8000-000000000206','/live']:
   resp=p.goto(pub+route,wait_until='domcontentloaded')
   if resp.status!=200 or p.locator('.edition-status').count():routeFailures.append((width,route,resp.status,p.url))
   measure(p,'member-'+str(width)+route);screenshot(p,'member-'+str(width)+'-'+route[1:].replace('/','-'))
 p.goto(pub+'/account/assessments/00000000-0000-4000-8000-000000000206');p.get_by_text('الخيار الأول',exact=True).click();p.get_by_text('تم حفظ الإجابة.',exact=True).wait_for(timeout=10000);p.reload();assert p.locator('input[type=radio]').first.is_checked()
 p.goto(pub+'/account/certificates/00000000-0000-4000-8000-000000000207');p.wait_for_function("document.querySelector('img[alt^=شهادة]')?.naturalWidth>0");svg=p.request.get(pub+'/api/certificates/00000000-0000-4000-8000-000000000207?download=1');assert svg.status==200 and 'attachment' in svg.headers['content-disposition'] and 'طالب الاختبار الأول' in svg.text();assert 'data:font/woff2;base64,' in svg.text()
 c.close()
 c=b.new_context(viewport={'width':390,'height':844},reduced_motion='reduce',service_workers='block');p=c.new_page();p.goto(pub);assert not p.get_by_role('button',name='إيقاف حركة الإعلان').is_visible();p.locator('.heritage-news-text').click();assert p.locator('.heritage-news-expanded').is_visible();measure(p,'reduced-motion')
 c.close();b.close()
print({'visits':visits,'errors':errors,'warnings':warnings,'overflows':overflows,'routeFailures':routeFailures})
assert not errors and not warnings and not overflows and not routeFailures
