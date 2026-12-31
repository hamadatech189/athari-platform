"""Local synthetic UI integration smoke. This is not a production or SQL test."""
import os
from playwright.sync_api import sync_playwright
assert os.environ.get('ATHARI_TEST_AUTH')=='1'
pub='http://localhost:3000';admin='http://localhost:3001'
cid='00000000-0000-4000-8000-000000000201';eid='00000000-0000-4000-8000-000000000204';lid='00000000-0000-4000-8000-000000000203';aid='00000000-0000-4000-8000-000000000206';cert='00000000-0000-4000-8000-000000000207'
errors=[];overflows=[];pages=0
def visit(p,base,route):
 global pages
 r=p.goto(base+route,wait_until='networkidle');assert r.status==200,(route,r.status)
 assert not p.locator('.edition-status').count(),(route,'error page')
 a=p.evaluate('({w:document.documentElement.clientWidth,s:document.documentElement.scrollWidth})')
 if a['s']>a['w']+2:overflows.append((route,a))
 pages+=1
with sync_playwright() as w:
 b=w.chromium.launch(executable_path='/tmp/chromium',headless=True,args=['--no-sandbox','--disable-dev-shm-usage','--no-zygote'])
 c=b.new_context(viewport={'width':390,'height':900},service_workers='block');p=c.new_page();p.on('pageerror',lambda e:errors.append(str(e)))
 visit(p,admin,'/sign-in');p.locator('input[name=email],input[name=identifier],input[name=username]').first.fill('owner@example.test');p.locator('input[name=password]').fill('FixtureOnly2026!');p.locator('form button[type=submit]').click();p.wait_for_url(lambda u:'/sign-in' not in u and '/login' not in u,timeout=15000)
 for width in [320,390,1024,1440]:
  p.set_viewport_size({'width':width,'height':900})
  for route in ['/courses','/courses/'+cid,'/assessments','/assessments/'+eid,'/certificates','/education-reports','/announcements']:visit(p,admin,route)
  p.goto(admin+'/certificates',wait_until='networkidle');p.get_by_text('إنشاء قالب مخصص',exact=True).click();editor=p.locator('details[open]').filter(has_text='إنشاء قالب مخصص');assert editor.get_by_role('button',name='إضافة نص',exact=True).is_visible();editor.get_by_role('button',name='إضافة نص',exact=True).click()
  a=p.evaluate('({w:document.documentElement.clientWidth,s:document.documentElement.scrollWidth})')
  if a['s']>a['w']+2:overflows.append(('template editor',a))
 p.goto(pub+'/login');p.locator('input[name=email]').fill('alice@example.test');p.locator('input[name=password]').fill('FixtureOnly2026!');p.locator('form.auth-login-form button[type=submit]').click();p.wait_for_url(lambda u:'/login' not in u,timeout=15000)
 for width in [320,390,1024,1440]:
  p.set_viewport_size({'width':width,'height':900})
  for route in ['/courses','/courses/fixture-course','/exams','/courses/fixture-course/learn','/courses/fixture-course/learn/'+lid,'/account/assessments','/account/assessments/'+aid,'/account/certificates','/account/certificates/'+cert]:visit(p,pub,route)
 p.goto(pub+'/account/assessments/'+aid,wait_until='networkidle');p.get_by_text('الخيار الأول',exact=True).click();p.get_by_text('تم حفظ الإجابة.',exact=True).wait_for(timeout=10000);p.reload(wait_until='networkidle');assert p.locator('input[type=radio]').first.is_checked()
 p.goto(pub+'/account/certificates/'+cert,wait_until='networkidle');p.wait_for_function("document.querySelector('img[alt^=شهادة]')?.naturalWidth>0");svg=p.request.get(pub+'/api/certificates/'+cert+'?download=1');assert svg.status==200 and 'attachment' in svg.headers['content-disposition'] and 'طالب الاختبار الأول' in svg.text() and 'data:font/woff2;base64,' in svg.text()
 p.goto(pub+'/account/certificates/'+cert,wait_until='networkidle');p.screenshot(path='/tmp/athari-education-certificate-preview.png')
 c.close();b.close()
print({'pages':pages,'errors':errors,'overflows':overflows})
assert not errors and not overflows
