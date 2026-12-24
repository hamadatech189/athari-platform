'use client';

import {useCallback,useEffect,useMemo,useRef,useState,useSyncExternalStore} from 'react';
const subscribeZoom=()=>()=>{};
const getZoomSnapshot=()=>{try{return localStorage.getItem('athari-book-zoom')??'';}catch{return '';}};

type Progress={page:number;updatedAt:string};
const validPage=(value:unknown):value is number=>typeof value==='number'&&Number.isSafeInteger(value)&&value>0&&value<=100000;

export function BookReader({contentId,src,title}:{contentId:string;src:string;title:string}){
  const [page,setPage]=useState(1);
  const [pageInput,setPageInput]=useState('1');
  const savedZoom=useSyncExternalStore<string|undefined>(subscribeZoom,getZoomSnapshot,()=>undefined);
  const [zoomOverride,setZoomOverride]=useState<number|null>(null);
  const storedZoom=Number(savedZoom);
  const initialZoom=Number.isFinite(storedZoom)&&storedZoom>=50&&storedZoom<=200?storedZoom:100;
  const zoom=zoomOverride??initialZoom;
  const zoomReady=savedZoom!==undefined;
  const setZoom=useCallback((value:number|((n:number)=>number))=>{setZoomOverride(prev=>typeof value==='function'?value(prev??initialZoom):value);},[initialZoom]);
  const [search,setSearch]=useState('');
  const [searchInput,setSearchInput]=useState('');
  const [ready,setReady]=useState(false);
  const [message,setMessage]=useState('يتم حفظ آخر صفحة على هذا الجهاز.');
  const shell=useRef<HTMLDivElement>(null);
  const changePage=useCallback((next:number)=>{const bounded=Math.max(1,Math.min(100000,next));setPage(bounded);setPageInput(String(bounded));},[]);


  useEffect(()=>{
    if(!zoomReady)return;
    try{localStorage.setItem('athari-book-zoom',String(zoom));}catch{}
  },[zoom,zoomReady]);

  useEffect(()=>{
    function onKeyDown(event:KeyboardEvent){
      const target=event.target;
      if(target instanceof HTMLElement && (target.isContentEditable || ['INPUT','TEXTAREA','SELECT','BUTTON'].includes(target.tagName)))return;
      if(event.altKey||event.ctrlKey||event.metaKey)return;
      if(event.key==='ArrowLeft'){event.preventDefault();changePage(page+1);}
      else if(event.key==='ArrowRight'){event.preventDefault();changePage(page-1);}
      else if(event.key==='+'||event.key==='='){event.preventDefault();setZoom(value=>Math.min(200,value+10));}
      else if(event.key==='-'){event.preventDefault();setZoom(value=>Math.max(50,value-10));}
    }
    window.addEventListener('keydown',onKeyDown);
    return()=>window.removeEventListener('keydown',onKeyDown);
  },[page,setZoom,changePage]);

  useEffect(()=>{
    let active=true;
    const key=`athari-book-progress:${contentId}`;
    let local:Progress|null=null;
    try{
      const raw=localStorage.getItem(key);
      if(raw){
        const parsed=JSON.parse(raw) as Progress;
        if(validPage(parsed.page)&&typeof parsed.updatedAt==='string')local=parsed;
      }
    }catch{}
    void fetch(`/api/reading-progress?content_id=${encodeURIComponent(contentId)}`,{cache:'no-store',credentials:'same-origin'})
      .then(async response=>{
        if(!response.ok)return null;
        return await response.json() as {page_number?:number;updated_at?:string};
      })
      .then(remote=>{
        if(!active)return;
        let chosen=local;
        if(remote&&validPage(remote.page_number)&&typeof remote.updated_at==='string'){
          const server={page:remote.page_number,updatedAt:remote.updated_at};
          if(!chosen||Date.parse(server.updatedAt)>=Date.parse(chosen.updatedAt))chosen=server;
          setMessage('سيتم حفظ تقدم القراءة في حسابك.');
        }
        if(chosen){setPage(chosen.page);setPageInput(String(chosen.page));}
        setReady(true);
      })
      .catch(()=>{if(active){if(local){setPage(local.page);setPageInput(String(local.page));}setReady(true);}});
    return()=>{active=false;};
  },[contentId]);

  useEffect(()=>{
    if(!ready)return;
    const updatedAt=new Date().toISOString();
    try{localStorage.setItem(`athari-book-progress:${contentId}`,JSON.stringify({page,updatedAt}));}catch{}
    void fetch('/api/reading-progress',{method:'POST',headers:{'Content-Type':'application/json'},credentials:'same-origin',body:JSON.stringify({content_id:contentId,page_number:page})})
      .then(response=>{if(response.ok)setMessage('تم حفظ آخر صفحة في حسابك.');})
      .catch(()=>setMessage('تم حفظ آخر صفحة على هذا الجهاز.'));
  },[contentId,page,ready]);

  const frameSrc=useMemo(()=>{
    const params=[`page=${page}`,`zoom=${zoom}`];
    if(search.trim())params.push(`search=${encodeURIComponent(search.trim())}`);
    return `${src}#${params.join('&')}`;
  },[src,page,zoom,search]);

  function goToPage(){const next=Number.parseInt(pageInput,10);if(validPage(next))changePage(next);}
  function fullscreen(){const element=shell.current;if(element?.requestFullscreen)void element.requestFullscreen().catch(()=>setMessage('تعذر تفعيل ملء الشاشة في هذا المتصفح.'));}

  return <section className="athari-book-reader" ref={shell} aria-label={`قارئ ${title}`}>
    <div className="athari-reader-toolbar">
      <div className="athari-reader-page-controls">
        <button type="button" onClick={()=>changePage(page-1)} disabled={page<=1}>السابقة</button>
        <label>رقم الصفحة<input aria-label="رقم الصفحة" type="number" min="1" max="100000" value={pageInput} onChange={event=>setPageInput(event.target.value)} onKeyDown={event=>{if(event.key==='Enter')goToPage();}}/></label>
        <button type="button" onClick={goToPage}>انتقال</button>
        <button type="button" onClick={()=>changePage(page+1)}>التالية</button>
      </div>
      <div className="athari-reader-zoom">
        <button type="button" aria-label="تصغير" onClick={()=>setZoom(value=>Math.max(50,value-10))} disabled={zoom<=50}>−</button>
        <span>{zoom}%</span>
        <button type="button" aria-label="تكبير" onClick={()=>setZoom(value=>Math.min(200,value+10))} disabled={zoom>=200}>+</button>
        <button type="button" onClick={()=>setZoom(100)}>الحجم الأصلي</button>
        <button type="button" onClick={fullscreen}>ملء الشاشة</button>
        <a className="archive-link" href={src} target="_blank" rel="noopener noreferrer">فتح / تنزيل الملف</a>
      </div>
    </div>
    <form className="athari-reader-search" onSubmit={event=>{event.preventDefault();setSearch(searchInput);}}>
      <label>بحث داخل نص PDF<input value={searchInput} maxLength={100} onChange={event=>setSearchInput(event.target.value)} placeholder="اكتب كلمة للبحث داخل الملف"/></label>
      <button type="submit">بحث</button>
      {search&&<button type="button" onClick={()=>{setSearch('');setSearchInput('');}}>مسح البحث</button>}
    </form>
    <iframe className="archive-pdf" src={frameSrc} title={`قارئ PDF: ${title}`} loading="lazy" allow="fullscreen"/>
    <p className="athari-reader-status" role="status" aria-live="polite">{message} أدوات البحث والصفحات والتكبير داخل عارض PDF قد تختلف حسب المتصفح، ولا يعمل البحث النصي إلا إذا كان نص الملف قابلًا للتحديد.</p>
    <p className="athari-reader-status">اختصارات لوحة المفاتيح: ← الصفحة التالية، → الصفحة السابقة، + تكبير، − تصغير.</p>
  </section>;
}
