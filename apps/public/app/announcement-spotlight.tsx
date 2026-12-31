'use client';

import Link from 'next/link';
import {useSyncExternalStore,useMemo,useState,useEffect} from 'react';
import {Megaphone,Pause,Play,ChevronLeft,ChevronRight,X} from 'lucide-react';
import {readableText} from '@athari/shared/theme';

type Announcement = {id:string;title:string;body:string|null;target_url:string|null;background_color:string|null;text_color:string|null;announcement_type?:string;dismissible?:boolean};
const STORAGE_KEY='athari-dismissed-announcements-v2';
const EVENT='athari-announcement-dismissed';
function subscribeDismissed(onChange:()=>void){window.addEventListener('storage',onChange);window.addEventListener(EVENT,onChange);return()=>{window.removeEventListener('storage',onChange);window.removeEventListener(EVENT,onChange);};}
function getDismissedSnapshot(){try{return localStorage.getItem(STORAGE_KEY)??'[]';}catch{return '[]';}}
function getServerDismissedSnapshot(){return '[]';}
function readDismissed(raw:string):string[]{try{const value:unknown=JSON.parse(raw);return Array.isArray(value)?value.filter((item):item is string=>typeof item==='string'):[];}catch{return [];}}
function subscribeMotion(onChange:()=>void){const q=matchMedia('(prefers-reduced-motion: reduce)');q.addEventListener('change',onChange);return()=>q.removeEventListener('change',onChange);}
const getMotion=()=>matchMedia('(prefers-reduced-motion: reduce)').matches;
const colorOr=(value:string|null,fallback:string)=>/^#[\da-f]{6}$/i.test(value??'')?value!:fallback;

export function AnnouncementSpotlight({announcements,displayStyle='bar'}:{announcements:Announcement[];displayStyle?: 'card' | 'bar' | 'minimal'}){
 const snapshot=useSyncExternalStore(subscribeDismissed,getDismissedSnapshot,getServerDismissedSnapshot);
 const reduced=useSyncExternalStore(subscribeMotion,getMotion,()=>false);
 const [dismissedOverride,setDismissed]=useState<string[]|null>(null);
 const dismissed=useMemo(()=>dismissedOverride??readDismissed(snapshot),[dismissedOverride,snapshot]);
 const visible=useMemo(()=>announcements.filter(item=>item.dismissible===false||!dismissed.includes(item.id)),[announcements,dismissed]);
 const [index,setIndex]=useState(0);
 const [paused,setPaused]=useState(false);
 const [interacting,setInteracting]=useState(false);
 const [expanded,setExpanded]=useState(false);
 const current=visible[index%Math.max(1,visible.length)];
 const moving=!paused&&!reduced&&!expanded&&displayStyle!=='minimal';
 useEffect(()=>{
  if(!moving||interacting||visible.length<2)return;
  // Allow the complete text an opportunity to pass before the next campaign.
  const delay=Math.max(12000,Math.min(45000,5000+(current.title.length+(current.body?.length??0))*100));
  const timer=setTimeout(()=>setIndex(i=>i+1),delay);
  return()=>clearTimeout(timer);
 },[moving,interacting,visible.length,current]);
 if(!current)return null;
 const dismiss=()=>{const next=[...new Set([...dismissed,current.id])];setDismissed(next);try{localStorage.setItem(STORAGE_KEY,JSON.stringify(next));window.dispatchEvent(new Event(EVENT));}catch{/* storage optional */}};
 const background=colorOr(current.background_color,'#112b50');
 const color=readableText(colorOr(current.text_color,'#fffaf0'),background);
 let href='/';
 try{const candidate=current.target_url??'/';if(candidate.startsWith('/')&&!candidate.startsWith('//')&&!candidate.includes('\\'))href=candidate;else{const url=new URL(candidate);if(url.protocol==='https:'&&!url.username&&!url.password)href=url.href;}}catch{/* invalid legacy URL */}
 const message=<><strong>{current.title}</strong>{current.body&&<span> • {current.body}</span>}</>;
 const shift=(step:number)=>{setIndex(i=>(i+step+visible.length)%visible.length);setExpanded(false);};
 return <section className={`heritage-news heritage-news--${displayStyle}`} aria-label="إعلانات المنصة" style={{background,color}} onMouseEnter={()=>setInteracting(true)} onMouseLeave={()=>setInteracting(false)} onFocusCapture={()=>setInteracting(true)} onBlurCapture={e=>{if(!e.currentTarget.contains(e.relatedTarget as Node))setInteracting(false);}}>
  <div className="heritage-news-inner">
   <span className="heritage-news-label"><Megaphone size={17} aria-hidden="true"/> <span>{({general:'إعلانات المنصة',course:'الدورات',exam:'الاختبارات',urgent:'عاجل',maintenance:'صيانة'} as Record<string,string>)[current.announcement_type??'general']??'إعلانات المنصة'}</span></span>
   <div className="heritage-news-window" data-moving={moving} data-interacting={interacting}>
    <button type="button" className="heritage-news-text" onClick={()=>setExpanded(v=>!v)} aria-expanded={expanded} aria-label={`عرض الإعلان: ${current.title}`}>
     <span key={current.id} className="heritage-news-track" style={{animationDuration:`${Math.max(14,Math.min(60,6+(current.title.length+(current.body?.length??0))*.13))}s`}}>
      <span className="heritage-news-message">{message}</span><span className="heritage-news-message" aria-hidden="true">{message}</span>
     </span>
    </button>
   </div>
   <div className="heritage-news-controls">
    {visible.length>1&&<><button type="button" aria-label="الإعلان السابق" onClick={()=>shift(-1)}><ChevronRight size={17}/></button><button type="button" aria-label="الإعلان التالي" onClick={()=>shift(1)}><ChevronLeft size={17}/></button></>}
    {displayStyle!=='minimal'&&<button className="heritage-news-motion-toggle" type="button" hidden={reduced} aria-label={paused?'تشغيل حركة الإعلان':'إيقاف حركة الإعلان'} onClick={()=>setPaused(v=>!v)}>{paused?<Play size={16}/>:<Pause size={16}/>}</button>}
    {href!=='/'&&<Link className="heritage-news-link" href={href} {...(href.startsWith('https:')?{target:'_blank',rel:'noopener noreferrer'}:{})}>التفاصيل</Link>}
    {current.dismissible!==false&&<button type="button" aria-label="إخفاء الإعلان" onClick={dismiss}><X size={16}/></button>}
   </div>
  </div>
  {(expanded||paused||displayStyle==='minimal')&&<div className="heritage-news-expanded">{message}</div>}
 </section>;
}
