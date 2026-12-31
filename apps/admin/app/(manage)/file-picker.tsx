'use client';
import {useEffect,useRef,useState} from 'react';
import {Upload} from 'tus-js-client';
import {beginUpload,finishUpload,beginEducationUpload,finishEducationUpload} from './upload-actions';
type Option={id:string;name:string};
type Ticket={path:string;token:string;provider:string;url?:string};
export function FilePicker({field,label,current,options,accept,scope='general'}:{field:string;label:string;current:string;options:Option[];accept:string;scope?:'general'|'education'}){
 const [selected,setSelected]=useState(current),[added,setAdded]=useState<Option|null>(null),[message,setMessage]=useState(''),[busy,setBusy]=useState(false),[percent,setPercent]=useState(0),[pending,setPending]=useState(false),[filename,setFilename]=useState('');
 const root=useRef<HTMLDivElement>(null),blocked=useRef(false),running=useRef(false),fileRef=useRef<File|null>(null),ticket=useRef<Ticket|null>(null),transfer=useRef<Upload|null>(null),xhr=useRef<XMLHttpRequest|null>(null),stored=useRef(false),generation=useRef({value:0});
 useEffect(()=>{const activeGeneration=generation.current;const form=root.current?.closest('form');const guard=(event:Event)=>{if(blocked.current){event.preventDefault();event.stopPropagation();setMessage('أكمل الرفع أو ألغِ المحاولة أولًا.');}};form?.addEventListener('submit',guard,true);return()=>{form?.removeEventListener('submit',guard,true);activeGeneration.value++;xhr.current?.abort();void transfer.current?.abort().catch(()=>{});};},[]);
 async function complete(file:File,seq:number){
  if(seq!==generation.current.value||!ticket.current)return;
  stored.current=true;setPercent(100);setMessage('اكتمل النقل، جاري تسجيل الملف...');
  try{const result=await (scope==='education'?finishEducationUpload(ticket.current.path,ticket.current.provider):finishUpload(ticket.current.path,ticket.current.provider));if(seq!==generation.current.value)return;if('error' in result||!result.id)throw new Error(result.error||'تعذر تسجيل الملف');setAdded({id:result.id,name:file.name});setSelected(result.id);blocked.current=false;setPending(false);setMessage('تم رفع الملف، يمكنك الحفظ والنشر.');}
  catch(e){if(seq===generation.current.value)setMessage(e instanceof Error?e.message:'تعذر تسجيل الملف؛ أعد المحاولة.');}
  finally{if(seq===generation.current.value){running.current=false;setBusy(false);}}
 }
 async function start(file:File, fresh:boolean){
  if(running.current)return;
  if(!accept.split(',').includes(file.type)||file.size<1||file.size>50000000){setMessage('نوع غير مدعوم أو الحجم يتجاوز 50 ميجابايت.');return;}
  running.current=true;blocked.current=true;setBusy(true);setPending(true);setFilename(file.name);const seq=++generation.current.value;
  if(fresh){fileRef.current=file;ticket.current=null;transfer.current=null;stored.current=false;setPercent(0);}
  try{
   if(stored.current){await complete(file,seq);return;}
   if(!ticket.current){const result=await (scope==='education'?beginEducationUpload(file.type,file.size):beginUpload(file.type,file.size));if(seq!==generation.current.value)return;if('error' in result||!result.path||!result.provider)throw new Error(result.error||'تعذر بدء الرفع');ticket.current={path:result.path,token:result.token,provider:result.provider,url:result.url};}
   if(ticket.current.provider==='r2'){
    const t=ticket.current;if(!t.url)throw new Error('رابط الرفع غير متاح');
    const req=new XMLHttpRequest();xhr.current=req;req.open('PUT',t.url);req.setRequestHeader('Content-Type',file.type);req.setRequestHeader('If-None-Match','*');
    req.upload.onprogress=e=>{if(seq===generation.current.value&&e.lengthComputable)setPercent(Math.min(99,Math.floor(e.loaded/e.total*100)));};
    const failed=()=>{if(seq!==generation.current.value)return;running.current=false;setBusy(false);setMessage('تعطل الرفع أو انتهت صلاحية الرابط. أعد المحاولة أو ألغها.');};
    req.onerror=failed;req.ontimeout=failed;req.onload=()=>{if(seq!==generation.current.value)return;if((req.status>=200&&req.status<300)||req.status===412)void complete(file,seq);else failed();};
    setMessage('جاري الرفع المباشر إلى R2...');req.send(file);return;
   }
   if(!transfer.current){const t=ticket.current;const base=new URL(process.env.NEXT_PUBLIC_SUPABASE_URL!);if(/^[a-z0-9]+\.supabase\.co$/.test(base.hostname))base.hostname=base.hostname.replace('.supabase.co','.storage.supabase.co');
    transfer.current=new Upload(file,{endpoint:new URL('/storage/v1/upload/resumable/sign',base).href,headers:{'x-signature':t.token,apikey:process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!},metadata:{bucketName:'athari-direct',objectName:t.path,contentType:file.type,cacheControl:'0'},chunkSize:6*1024*1024,retryDelays:[0,1000,3000,5000,10000],uploadDataDuringCreation:true,storeFingerprintForResuming:false,removeFingerprintOnSuccess:true});
   }
   transfer.current.options.onProgress=(sent,total)=>{if(seq===generation.current.value)setPercent(Math.floor(sent/total*100));};
   transfer.current.options.onError=()=>{if(seq!==generation.current.value)return;running.current=false;setBusy(false);setMessage('تعطل الرفع. اضغط استكمال المحاولة أو ألغها.');};
   transfer.current.options.onSuccess=()=>{void complete(file,seq);};
   setMessage('جاري رفع الملف...');transfer.current.start();
  }catch(e){if(seq===generation.current.value){running.current=false;setBusy(false);setMessage(e instanceof Error?e.message:'تعذر الرفع');}}
 }
 async function stop(discard:boolean){generation.current.value++;setBusy(true);try{xhr.current?.abort();xhr.current=null;await transfer.current?.abort();}catch{setMessage('تعذر إيقاف الاتصال.');}finally{running.current=false;setBusy(false);if(discard){transfer.current=null;ticket.current=null;fileRef.current=null;stored.current=false;blocked.current=false;setPending(false);setPercent(0);setMessage('ألغيت المحاولة؛ لم يتغير الملف السابق.');}else{setMessage('تم إيقاف الرفع مؤقتًا. يمكنك إعادة المحاولة (R2 يبدأ النقل من البداية).');}}}
 return <div ref={root}><label>{label}<input type="file" accept={accept} disabled={busy||pending} onChange={e=>{const f=e.target.files?.[0];if(f)void start(f,true);e.target.value='';}}/></label><div onDragOver={e=>e.preventDefault()} onDrop={e=>{e.preventDefault();if(!busy&&!pending&&e.dataTransfer.files[0])void start(e.dataTransfer.files[0],true);}} style={{border:'1px dashed currentColor',padding:12,borderRadius:8}}>أو اسحب الملف هنا (50 ميجابايت كحد أقصى)</div><label>أو اختيار ملف سبق رفعه<select name={field} value={selected} disabled={busy||pending} onChange={e=>{setSelected(e.target.value);setMessage('');}}><option value="">بدون ملف</option>{options.map(a=><option key={a.id} value={a.id}>{a.name}</option>)}{added&&!options.some(a=>a.id===added.id)&&<option value={added.id}>{added.name}</option>}{current&&!options.some(a=>a.id===current)&&added?.id!==current&&<option value={current}>الملف الحالي</option>}</select></label>{pending&&<div><p>{filename} — {percent}%</p><progress max={100} value={percent} aria-label="تقدم الرفع"/>{busy&&percent<100&&<button type="button" onClick={()=>void stop(false)}>إيقاف مؤقت</button>}{!busy&&<><button type="button" onClick={()=>{if(fileRef.current)void start(fileRef.current,false);}}>استكمال المحاولة</button><button type="button" onClick={()=>void stop(true)}>إلغاء المحاولة</button></>}</div>}{message&&<p role="status" aria-live="polite">{message}</p>}</div>;
}
