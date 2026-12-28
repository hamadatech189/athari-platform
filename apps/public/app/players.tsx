'use client';
import Image from 'next/image';
import {useEffect,useRef,useState,useSyncExternalStore} from 'react';
const subscribeSettings=()=>()=>{};
const serverSetting=()=>1;
function usePlayerSetting(key:string,kind:'speed'|'volume'){
    const stored=useSyncExternalStore(subscribeSettings,()=>{try{const value=Number(localStorage.getItem(key));return (kind==='speed'?[.75,1,1.25,1.5,2].includes(value):Number.isFinite(value)&&value>=0&&value<=1)?value:1;}catch{return 1;}},serverSetting);
    const [override,setOverride]=useState<number|null>(null);
    return [override??stored,setOverride] as const;
}
export function AudioPlayer({src}:{src:string}){
 const ref=useRef<HTMLAudioElement>(null);
const [speed,setSpeed]=usePlayerSetting('athari-audio-speed','speed');const [volume,setVolume]=usePlayerSetting('athari-audio-volume','volume');const [status,setStatus]=useState('');
 useEffect(()=>{if(ref.current){ref.current.playbackRate=speed;ref.current.volume=volume;}},[speed,volume]);
 function changeSpeed(value:number){setSpeed(value);try{localStorage.setItem('athari-audio-speed',String(value));}catch{}}
 function changeVolume(value:number){setVolume(value);try{localStorage.setItem('athari-audio-volume',String(value));}catch{}}
 function skip(seconds:number){const audio=ref.current;if(!audio)return;audio.currentTime=Math.max(0,Number.isFinite(audio.duration)?Math.min(audio.duration,audio.currentTime+seconds):audio.currentTime+seconds);}
 return <div className="archive-player" aria-label="مشغل الدرس الصوتي">
  <audio ref={ref} controls preload="none" src={src} onError={()=>setStatus('تعذر تحميل الملف الصوتي. تحقق من الاتصال أو حاول لاحقًا.')} onCanPlay={()=>setStatus('')} />
  <div className="archive-pages">
   <button type="button" onClick={()=>skip(-15)}>رجوع 15 ثانية</button>
   <button type="button" onClick={()=>skip(15)}>تقديم 15 ثانية</button>
   <label>السرعة <select aria-label="سرعة التشغيل" value={speed} onChange={e=>changeSpeed(Number(e.target.value))}>{[.75,1,1.25,1.5,2].map(n=><option key={n} value={n}>{n}x</option>)}</select></label>
   <label>مستوى الصوت <input aria-label="مستوى الصوت" type="range" min="0" max="1" step="0.05" value={volume} onChange={e=>changeVolume(Number(e.target.value))}/></label>
  </div>
  <p role="status" aria-live="polite">{status}</p>
 </div>;
}
export function VideoPlayer({src,id,poster,originalSrc,optimized=false,subtitleSrc}:{src:string;id:string;poster?:string;originalSrc?:string;optimized?:boolean;subtitleSrc?:string}){
 const ref=useRef<HTMLVideoElement>(null),last=useRef(0),lastSaved=useRef(0),lastRemote=useRef(0),resume=useRef<number|null>(null),autoplay=useRef(false);
 const [quality,setQuality]=useState('light'),[status,setStatus]=useState('');
const [videoSpeed,setVideoSpeed]=usePlayerSetting('athari-video-speed','speed');const [videoVolume,setVideoVolume]=usePlayerSetting('athari-video-volume','volume');const source=quality==='original'&&originalSrc?originalSrc:src;
 useEffect(()=>{const video=ref.current;if(video){video.playbackRate=videoSpeed;video.volume=videoVolume;}},[videoSpeed,videoVolume]);
 function changeVideoSpeed(value:number){setVideoSpeed(value);try{localStorage.setItem('athari-video-speed',String(value));}catch{}}
 function changeVideoVolume(value:number){setVideoVolume(value);try{localStorage.setItem('athari-video-volume',String(value));}catch{}}
 function skipVideo(seconds:number){const video=ref.current;if(!video)return;video.currentTime=Math.max(0,Number.isFinite(video.duration)?Math.min(video.duration,video.currentTime+seconds):video.currentTime+seconds);}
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
 return <div className="archive-player"><video ref={ref} controls playsInline preload="metadata" src={source} poster={poster} crossOrigin={subtitleSrc?'anonymous':undefined} onLoadedMetadata={loaded} onPause={()=>saveProgress(true)} onEnded={()=>saveProgress(true,true)} onWaiting={()=>setStatus('جاري تحميل الفيديو...')} onStalled={()=>setStatus('الاتصال بطيء؛ انتظر قليلًا أو اختر الجودة الاقتصادية.')} onPlaying={()=>setStatus('')} onCanPlay={()=>setStatus('')} onError={()=>setStatus('تعذر تشغيل الفيديو. أعد المحاولة أو اختر جودة أخرى.')} onTimeUpdate={()=>{const t=ref.current?.currentTime??0;if(Math.abs(t-last.current)>5){last.current=t;saveProgress();}}}>{subtitleSrc&&<track kind="subtitles" srcLang="ar" label="العربية" src={subtitleSrc} default/>}</video>
 {optimized&&originalSrc&&<label>جودة الفيديو <select value={quality} onChange={e=>switchQuality(e.target.value)}><option value="light">اقتصادية — إنترنت بطيء</option><option value="original">الملف الأصلي</option></select></label>}
 <div className="archive-pages">
  <button type="button" onClick={()=>skipVideo(-10)}>رجوع 10 ثوانٍ</button>
  <button type="button" onClick={()=>skipVideo(10)}>تقديم 10 ثوانٍ</button>
  <label>سرعة العرض <select aria-label="سرعة عرض الفيديو" value={videoSpeed} onChange={e=>changeVideoSpeed(Number(e.target.value))}>{[.75,1,1.25,1.5,2].map(n=><option key={n} value={n}>{n}x</option>)}</select></label>
  <label>مستوى الصوت <input aria-label="مستوى صوت الفيديو" type="range" min="0" max="1" step="0.05" value={videoVolume} onChange={e=>changeVideoVolume(Number(e.target.value))}/></label>
 </div>
 <p role="status" aria-live="polite">{status}</p>{status&&<button type="button" onClick={retry}>إعادة محاولة التشغيل</button>}</div>;
}
type TimedTranscriptSegment={start_seconds:number;text:string};
export function Transcript({body,segments=[],audioSrc}:{body:string;segments?:TimedTranscriptSegment[];audioSrc?:string}){
 const [q,setQ]=useState('');
 const audio=useRef<HTMLAudioElement>(null);
 const lines=segments.length?segments.map(segment=>({text:segment.text,time:segment.start_seconds})):body.split(/\n+/).map(text=>({text,time:null as number|null}));
 const formatTime=(seconds:number)=>`${Math.floor(seconds/60)}:${String(Math.floor(seconds%60)).padStart(2,'0')}`;
 const matches=(text:string)=>!q||text.toLocaleLowerCase('ar').includes(q.toLocaleLowerCase('ar'));
 return <section><h2>التفريغ النصي</h2>
  {audioSrc&&<div className="archive-player"><audio ref={audio} controls preload="metadata" src={audioSrc}/></div>}
  <label>بحث داخل النص <input value={q} onChange={e=>setQ(e.target.value)} maxLength={100}/></label>
  <div className="archive-prose">{lines.map((line,i)=>matches(line.text)&&<p key={i} className="athari-transcript-line">{line.time!==null&&<>{audioSrc?<button type="button" className="athari-transcript-time" onClick={()=>{if(audio.current){audio.current.currentTime=line.time??0;void audio.current.play().catch(()=>{});}}}>{formatTime(line.time)}</button>:<span className="athari-transcript-time">{formatTime(line.time)}</span>} </>}{line.text}</p>)}</div>
 </section>;
}
export function ShareButton(){const [message,setMessage]=useState('');return <div><button className="archive-link" onClick={async()=>{try{if(navigator.share){await navigator.share({title:document.title,url:location.href});}else{await navigator.clipboard.writeText(location.href);setMessage('تم نسخ الرابط');}}catch{setMessage('تعذر المشاركة؛ يمكنك نسخ الرابط من شريط العنوان.');}}}>مشاركة المادة</button><span role="status"> {message}</span></div>;}

type YouTubePlayerInstance={
 getCurrentTime:()=>number;
 getDuration:()=>number;
 seekTo:(seconds:number,allowSeekAhead:boolean)=>void;
 destroy:()=>void;
};
type YouTubeApi={
 Player:new(element:HTMLElement,options:{
  events?:{
   onReady?:(event:{target:YouTubePlayerInstance})=>void;
   onStateChange?:(event:{data:number;target:YouTubePlayerInstance})=>void;
   onError?:()=>void;
  };
 })=>YouTubePlayerInstance;
};
declare global {
 interface Window {
  YT?:YouTubeApi;
  onYouTubeIframeAPIReady?:()=>void;
 }
}
let youtubeApiPromise:Promise<void>|null=null;
function loadYouTubeApi():Promise<void>{
 if(window.YT?.Player)return Promise.resolve();
 if(youtubeApiPromise)return youtubeApiPromise;
 youtubeApiPromise=new Promise<void>((resolve,reject)=>{
  const previous=window.onYouTubeIframeAPIReady;
  const script=document.createElement('script');
  script.id='athari-youtube-iframe-api';
  script.src='https://www.youtube.com/iframe_api';
  script.async=true;
  let settled=false;
  const finish=(ok:boolean)=>{
   if(settled)return;
   settled=true;clearTimeout(timeout);
   window.onYouTubeIframeAPIReady=previous;
   script.onerror=null;
   if(ok)resolve();else{script.remove();reject(new Error('تعذر تحميل مشغل YouTube'));}
  };
  window.onYouTubeIframeAPIReady=()=>{try{previous?.();}finally{finish(!!window.YT?.Player);}};
  script.onerror=()=>finish(false);
  const timeout=setTimeout(()=>finish(!!window.YT?.Player),12000);
  document.getElementById(script.id)?.remove();
  document.head.appendChild(script);
 }).catch(error=>{youtubeApiPromise=null;throw error;});
 return youtubeApiPromise;
}

export function YouTubePlayer({id,title,contentId}:{id:string;title:string;contentId?:string}){
 const [active,setActive]=useState(false),[status,setStatus]=useState(''),[failed,setFailed]=useState(false),[retry,setRetry]=useState(0);
 const container=useRef<HTMLDivElement>(null);
 useEffect(()=>{
  if(!active||!container.current||!/^[A-Za-z0-9_-]{11}$/.test(id))return;
  const host=container.current;
  let disposed=false,interval:ReturnType<typeof setInterval>|null=null,lastRemote=0,ready=false,ended=false,played=false;
  let player:YouTubePlayerInstance|null=null,readyTimeout:ReturnType<typeof setTimeout>|null=null;
  const controller=new AbortController();
  const stopTimer=()=>{if(interval){clearInterval(interval);interval=null;}};
  const failure=()=>{if(disposed)return;stopTimer();if(readyTimeout)clearTimeout(readyTimeout);setFailed(true);setStatus('تعذر تشغيل فيديو YouTube. أعد المحاولة أو افتحه على YouTube.');};
  const save=(target:YouTubePlayerInstance,finished=false,force=false)=>{
   if(!contentId||!ready||(!played&&!finished)||ended&&!finished)return;
   let duration:number,current:number;
   try{duration=target.getDuration();current=target.getCurrentTime();}catch{return;}
   if(!Number.isFinite(duration)||duration<=0||duration>86400||!Number.isFinite(current))return;
   const position=finished?0:Math.max(0,Math.min(current,duration));
   const now=Date.now();
   try{
    localStorage.setItem(`athari-video-${contentId}`,String(position));
    localStorage.setItem(`athari-video-updated-${contentId}`,String(now));
   }catch{}
   if(force||now-lastRemote>=15000){
    lastRemote=now;
    void fetch('/api/media-progress',{method:'POST',headers:{'Content-Type':'application/json'},credentials:'same-origin',keepalive:true,body:JSON.stringify({content_id:contentId,position_seconds:position,duration_seconds:duration})}).catch(()=>{});
   }
  };
  const loadPosition=async()=>{
   if(!contentId)return 0;
   let local=0,localUpdated=0;
   try{local=Number(localStorage.getItem(`athari-video-${contentId}`))||0;localUpdated=Number(localStorage.getItem(`athari-video-updated-${contentId}`))||0;}catch{}
   const timeout=setTimeout(()=>controller.abort(),4000);
   try{
    const response=await fetch(`/api/media-progress?content_id=${encodeURIComponent(contentId)}`,{cache:'no-store',credentials:'same-origin',signal:controller.signal});
    if(response.ok){
     const remote=await response.json() as {position_seconds?:number;updated_at?:string};
     if(remote.updated_at&&Date.parse(remote.updated_at)>localUpdated&&Number.isFinite(Number(remote.position_seconds)))local=Number(remote.position_seconds);
    }
   }catch{}finally{clearTimeout(timeout);}
   return Number.isFinite(local)?Math.max(0,Math.min(86400,Math.floor(local))):0;
  };
  const saveOnLeave=()=>{if(player)save(player,false,true);};
  window.addEventListener('pagehide',saveOnLeave);
  void Promise.all([loadYouTubeApi(),loadPosition()]).then(([,local])=>{
   if(disposed||!window.YT?.Player)return;
   // Existing privacy-enhanced iframe; the documented API attaches to it.
   const iframe=document.createElement('iframe');
   const params=new URLSearchParams({enablejsapi:'1',autoplay:'1',playsinline:'1',rel:'0',hl:'ar',origin:window.location.origin,start:String(local)});
   iframe.src=`https://www.youtube-nocookie.com/embed/${id}?${params}`;
   iframe.title=title;iframe.allow='autoplay; encrypted-media; picture-in-picture; fullscreen';iframe.allowFullscreen=true;
   iframe.referrerPolicy='strict-origin-when-cross-origin';
   host.replaceChildren(iframe);
   readyTimeout=setTimeout(failure,15000);
   player=new window.YT.Player(iframe,{
    events:{
     onReady:event=>{
      if(disposed)return;
      ready=true;if(readyTimeout)clearTimeout(readyTimeout);
      const duration=event.target.getDuration();
      if(local>0&&duration>0&&local>=duration-2)event.target.seekTo(0,true);
      setStatus('');setFailed(false);
     },
     onStateChange:event=>{
      if(disposed)return;
      stopTimer();
      if(event.data===1){ended=false;played=true;setStatus('');interval=setInterval(()=>save(event.target),5000);}
      else if(event.data===2)save(event.target,false,true);
      else if(event.data===0){save(event.target,true,true);ended=true;}
     },
     onError:failure
    }
   });
  }).catch(failure);
  return()=>{
   disposed=true;controller.abort();stopTimer();
   if(readyTimeout)clearTimeout(readyTimeout);
   window.removeEventListener('pagehide',saveOnLeave);
   if(player){save(player,false,true);try{player.destroy();}catch{}}
   host.replaceChildren();
  };
 },[active,id,title,contentId,retry]);
 if(!/^[A-Za-z0-9_-]{11}$/.test(id))return null;
 return <div className="archive-player">
  {!active?<div className="c6-yt-poster"><Image width={480} height={360} unoptimized src={`https://i.ytimg.com/vi/${id}/hqdefault.jpg`} alt="" loading="lazy" decoding="async"/><button type="button" onClick={()=>setActive(true)}>▶ تشغيل الفيديو</button></div>:<div className="c6-yt-frame" aria-label={`مشغل ${title}`}><div ref={container}/></div>}
  <p className="muted" role="status" aria-live="polite">{status||(contentId?'يتم التشغيل عبر YouTube؛ يُحفظ موضع المشاهدة على هذا الجهاز وفي حسابك عند تسجيل الدخول.':'يتم التشغيل عبر YouTube.')}</p>
  {failed&&<button type="button" onClick={()=>{setFailed(false);setStatus('جاري إعادة المحاولة…');setRetry(x=>x+1)}}>إعادة محاولة التشغيل</button>}
  <a className="archive-link" href={`https://www.youtube.com/watch?v=${id}`} target="_blank" rel="noopener noreferrer">فتح على YouTube إذا تعذر التشغيل</a>
 </div>;
}

export function PrintButton(){return <button type="button" className="archive-link archive-print-button" onClick={()=>window.print()}>طباعة الفتوى</button>;}
