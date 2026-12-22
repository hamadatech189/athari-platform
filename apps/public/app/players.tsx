/* eslint-disable @next/next/no-img-element */
'use client';
import {useEffect,useRef,useState} from 'react';
export function AudioPlayer({src,id}:{src:string;id?:string}){
 const ref=useRef<HTMLAudioElement>(null);
 const lastSaved=useRef(0);
 const remoteResume=useRef<number|null>(null);
 const [message,setMessage]=useState('');
 useEffect(()=>{
  if(!id)return;
  let active=true;
  const key=`athari-audio-${id}`;
  let local=0;try{local=Number(localStorage.getItem(key))||0;}catch{}
  if(local>0&&ref.current&&ref.current.readyState>=1)ref.current.currentTime=local;
  void fetch(`/api/media-progress?content_id=${encodeURIComponent(id)}`,{cache:'no-store'}).then(r=>r.ok?r.json():null).then(data=>{
   if(!active)return;
   const remote=Number(data?.position_seconds);
   if(Number.isFinite(remote)&&remote>local){remoteResume.current=remote;if(ref.current&&ref.current.readyState>=1&&remote<ref.current.duration-2)ref.current.currentTime=remote;}
  }).catch(()=>{});
  return()=>{active=false;};
 },[id]);
 function save(force=false,finished=false){
  if(!id||!ref.current)return;
  const audio=ref.current;
  if(!Number.isFinite(audio.duration)||audio.duration<=0)return;
  const now=Date.now();if(!force&&now-lastSaved.current<15000)return;
  lastSaved.current=now;
  const position=finished?0:audio.currentTime;
  try{localStorage.setItem(`athari-audio-${id}`,String(position));}catch{}
  void fetch('/api/media-progress',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({content_id:id,position_seconds:position,duration_seconds:audio.duration})}).then(r=>{if(r.ok)setMessage('تم حفظ موضع الاستماع في حسابك.');}).catch(()=>{});
 }
 return <div className="archive-player"><audio ref={ref} controls preload="metadata" src={src} onLoadedMetadata={()=>{if(!id||!ref.current)return;try{const t=Math.max(Number(localStorage.getItem(`athari-audio-${id}`))||0,remoteResume.current??0);if(Number.isFinite(t)&&t>0&&t<ref.current.duration-2)ref.current.currentTime=t;}catch{}}} onTimeUpdate={()=>save()} onPause={()=>save(true)} onEnded={()=>save(true,true)}/><div className="archive-pages"><button type="button" onClick={()=>{if(ref.current)ref.current.currentTime=Math.max(0,ref.current.currentTime-15);}}>رجوع 15 ثانية</button><button type="button" onClick={()=>{if(ref.current&&Number.isFinite(ref.current.duration))ref.current.currentTime=Math.min(ref.current.duration,ref.current.currentTime+15);}}>تقديم 15 ثانية</button><label>السرعة <select defaultValue="1" onChange={e=>{if(ref.current)ref.current.playbackRate=Number(e.target.value);}}>{[.75,1,1.25,1.5,2].map(n=><option key={n}>{n}</option>)}</select></label></div>{message&&<p role="status">{message}</p>}</div>;
}
export function VideoPlayer({src,id,poster,originalSrc,optimized=false}:{src:string;id:string;poster?:string;originalSrc?:string;optimized?:boolean}){
 const ref=useRef<HTMLVideoElement>(null),last=useRef(0),lastSaved=useRef(0),lastRemote=useRef(0),resume=useRef<number|null>(null),autoplay=useRef(false);
 const [quality,setQuality]=useState('light'),[status,setStatus]=useState('');
 const source=quality==='original'&&originalSrc?originalSrc:src;
 useEffect(()=>{
  let active=true;const localKey=`athari-video-${id}`,updatedKey=`athari-video-updated-${id}`;
  let local=0,localUpdated=0;
  try{local=Number(localStorage.getItem(localKey))||0;localUpdated=Number(localStorage.getItem(updatedKey))||0;}catch{}
  resume.current=local;
  void fetch(`/api/media-progress?content_id=${encodeURIComponent(id)}`,{cache:'no-store',credentials:'same-origin'}).then(async response=>{
   if(!response.ok)return null;return await response.json() as {position_seconds?:number;updated_at?:string};
  }).then(remote=>{
   if(!active||!remote||!Number.isFinite(Number(remote.position_seconds)))return;
   if(remote.updated_at&&Date.parse(remote.updated_at)>localUpdated){
    const position=Math.max(0,Number(remote.position_seconds));resume.current=position;
    const video=ref.current;if(video&&video.readyState>=1&&position<video.duration-2)video.currentTime=position;
   }
  }).catch(()=>{});
  return()=>{active=false;};
 },[id]);
 function saveProgress(force=false,finished=false){
  const video=ref.current;if(!video||!Number.isFinite(video.duration)||video.duration<=0)return;
  const now=Date.now();if(!force&&now-lastSaved.current<5000)return;lastSaved.current=now;
  const position=finished?0:video.currentTime;
  try{localStorage.setItem(`athari-video-${id}`,String(position));localStorage.setItem(`athari-video-updated-${id}`,String(now));}catch{}
  if(force||now-lastRemote.current>=15000){lastRemote.current=now;void fetch('/api/media-progress',{method:'POST',headers:{'Content-Type':'application/json'},credentials:'same-origin',body:JSON.stringify({content_id:id,position_seconds:position,duration_seconds:video.duration})}).catch(()=>{});}
 }
 function switchQuality(value:string){const v=ref.current;if(v){resume.current=v.currentTime;autoplay.current=!v.paused;}setStatus('');setQuality(value);}
 function retry(){const v=ref.current;if(!v)return;resume.current=v.currentTime;autoplay.current=true;setStatus('جاري إعادة الاتصال...');v.load();}
 function loaded(){const v=ref.current;if(!v)return;let t=resume.current;resume.current=null;if(t===null){try{t=Number(localStorage.getItem(`athari-video-${id}`));}catch{}}if(t!==null&&Number.isFinite(t)&&t>0&&t<v.duration-2)v.currentTime=t;if(autoplay.current){autoplay.current=false;void v.play().catch(()=>setStatus('اضغط تشغيل لاستكمال المشاهدة.'));}}
 return <div className="archive-player"><video ref={ref} controls playsInline preload="metadata" src={source} poster={poster} onLoadedMetadata={loaded} onPause={()=>saveProgress(true)} onEnded={()=>saveProgress(true,true)} onWaiting={()=>setStatus('جاري تحميل الفيديو...')} onStalled={()=>setStatus('الاتصال بطيء؛ انتظر قليلًا أو اختر الجودة الاقتصادية.')} onPlaying={()=>setStatus('')} onCanPlay={()=>setStatus('')} onError={()=>setStatus('تعذر تشغيل الفيديو. أعد المحاولة أو اختر جودة أخرى.')} onTimeUpdate={()=>{const t=ref.current?.currentTime??0;if(Math.abs(t-last.current)>5){last.current=t;saveProgress();}}}/>
 {optimized&&originalSrc&&<label>جودة الفيديو <select value={quality} onChange={e=>switchQuality(e.target.value)}><option value="light">اقتصادية — إنترنت بطيء</option><option value="original">الملف الأصلي</option></select></label>}
 <label>سرعة العرض <select defaultValue="1" onChange={e=>{if(ref.current)ref.current.playbackRate=Number(e.target.value);}}>{[.75,1,1.25,1.5,2].map(n=><option key={n}>{n}</option>)}</select></label>
 <p role="status" aria-live="polite">{status}</p>{status&&<button type="button" onClick={retry}>إعادة محاولة التشغيل</button>}</div>;
}
type TimedTranscriptSegment={start_seconds:number;text:string};
export function Transcript({body,segments=[],audioSrc}:{body:string;segments?:TimedTranscriptSegment[];audioSrc?:string}){
 const [q,setQ]=useState('');
 const audio=useRef<HTMLAudioElement>(null);
 const lines=segments.length?segments.map(segment=>({text:segment.text,time:segment.start_seconds})):body.split(/\n+/).map(text=>({text,time:null as number|null}));
 const formatTime=(seconds:number)=>`${Math.floor(seconds/60)}:${String(Math.floor(seconds%60)).padStart(2,'0')}`;
 const term=q.trim().toLocaleLowerCase('ar');
 const matches=(text:string)=>!term||text.toLocaleLowerCase('ar').includes(term);
 const matchCount=lines.filter(line=>matches(line.text)).length;
 return <section><h2>التفريغ النصي</h2>
  {audioSrc&&<div className="archive-player"><audio ref={audio} controls preload="metadata" src={audioSrc}/></div>}
  <label>بحث داخل النص <input value={q} onChange={e=>setQ(e.target.value)} maxLength={100}/></label>
  <p role="status" aria-live="polite">{term?`${matchCount} نتيجة مطابقة`:`${lines.length} فقرة نصية`}</p>
  <div className="archive-prose">{lines.map((line,i)=>matches(line.text)&&<p key={i} className="athari-transcript-line">{line.time!==null&&<>{audioSrc?<button type="button" className="athari-transcript-time" onClick={()=>{if(audio.current){audio.current.currentTime=line.time??0;void audio.current.play().catch(()=>{});}}}>{formatTime(line.time)}</button>:<span className="athari-transcript-time">{formatTime(line.time)}</span>} </>}{line.text}</p>)}</div>
 </section>;
}
export function ShareButton(){const [message,setMessage]=useState('');return <div><button className="archive-link" onClick={async()=>{try{if(navigator.share){await navigator.share({title:document.title,url:location.href});}else{await navigator.clipboard.writeText(location.href);setMessage('تم نسخ الرابط');}}catch{setMessage('تعذر المشاركة؛ يمكنك نسخ الرابط من شريط العنوان.');}}}>مشاركة المادة</button><span role="status"> {message}</span></div>;}

export function YouTubePlayer({id,title}:{id:string;title:string}){
 const [active,setActive]=useState(false);
 if(!/^[A-Za-z0-9_-]{11}$/.test(id))return null;
 return <div className="archive-player"><div className="c6-yt-poster">{active?<iframe title={title} src={`https://www.youtube-nocookie.com/embed/${id}?autoplay=1&playsinline=1&hl=ar`} allow="accelerometer; autoplay; clipboard-write; encrypted-media; gyroscope; picture-in-picture; web-share" referrerPolicy="strict-origin-when-cross-origin" allowFullScreen/>:<><img src={`https://i.ytimg.com/vi/${id}/hqdefault.jpg`} alt="" loading="lazy" decoding="async"/><button type="button" onClick={()=>setActive(true)}>▶ تشغيل الفيديو</button></>}</div><p className="muted">يتم التشغيل عبر YouTube؛ يمكن تغيير الجودة من إعدادات المشغل.</p><a className="archive-link" href={`https://www.youtube.com/watch?v=${id}`} target="_blank" rel="noopener noreferrer">فتح على YouTube إذا تعذر التشغيل</a></div>;
}
