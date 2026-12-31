"""Synthetic local-only before/after benchmark. Field CWV requires real visitors."""
import os, statistics, json
from playwright.sync_api import sync_playwright
if os.environ.get("ATHARI_TEST_AUTH")!="1": raise RuntimeError("Local fixture only")
observer="""(() => {
 window.__v={lcp:0,cls:0,interaction:0};window.__shift=[];
 new PerformanceObserver(list=>{for (const e of list.getEntries()) window.__v.lcp=e.startTime}).observe({type:'largest-contentful-paint',buffered:true});
 new PerformanceObserver(list=>{for(const e of list.getEntries()) if(!e.hadRecentInput){window.__v.cls+=e.value;window.__shift.push({value:e.value,nodes:e.sources.map(s=>s.node?.className?.toString().slice(0,100))})}}).observe({type:'layout-shift',buffered:true});
 try{new PerformanceObserver(list=>{for(const e of list.getEntries())if(e.interactionId)window.__v.interaction=Math.max(window.__v.interaction,e.duration)}).observe({type:'event',durationThreshold:16,buffered:true});}catch{}
})()"""
with sync_playwright() as p:
 b=p.chromium.launch(executable_path=os.environ.get('ATHARI_CHROMIUM','/tmp/chromium'),headless=True,args=['--no-sandbox','--disable-dev-shm-usage','--no-zygote'])
 result={}
 for title,port in [('before',3002),('after',3000)]:
  result[title]={}
  for route in ['/','/books','/login']:
   samples=[]
   for _ in range(3):
    c=b.new_context(viewport={'width':390,'height':844},color_scheme='light',reduced_motion='reduce',service_workers='block');c.add_init_script(observer);page=c.new_page()
    cdp=c.new_cdp_session(page);cdp.send('Emulation.setCPUThrottlingRate',{'rate':4});cdp.send('Network.enable');cdp.send('Network.emulateNetworkConditions',{'offline':False,'latency':80,'downloadThroughput':200000,'uploadThroughput':90000})
    response=page.goto('http://localhost:'+str(port)+route,wait_until='networkidle',timeout=45000);assert response.status==200
    page.wait_for_timeout(600);page.evaluate("document.fonts.ready")
    # Close legacy modal campaigns only for comparable subsequent user input.
    for i in range(5):
     if page.locator('.ath-announcement-close').count():page.locator('.ath-announcement-close').first.click(timeout=5000);page.wait_for_timeout(180)
     else:break
    # A repeated controlled click is a lab interaction proxy, not a field INP.
    if route=='/':
     page.locator('.ath-menu-btn').first.click();page.wait_for_timeout(150)
     page.keyboard.press('Escape')
    elif route=='/login':page.locator('input[name=email]').click();page.locator('input[name=email]').fill('lab@example.test')
    else:page.locator('input[name=q]').click()
    page.wait_for_timeout(350);value=page.evaluate("({ ...window.__v, bytes:performance.getEntriesByType('resource').reduce((n,r)=>n+(r.transferSize||0),0)})")
    samples.append(value);
    if value['cls']>.1:print('shift',title,route,page.evaluate('window.__shift'),flush=True)
    c.close()
   result[title][route]={k:round(statistics.median([s[k] for s in samples]),2) for k in samples[0]};print(title,route,result[title][route],flush=True)
 b.close()
 print(json.dumps(result,ensure_ascii=False,indent=2))
