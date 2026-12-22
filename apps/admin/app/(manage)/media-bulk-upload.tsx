'use client';
import {useState} from 'react';
import {Upload} from 'tus-js-client';
import {beginUpload,finishUpload} from './upload-actions';

type Ticket={path:string;token:string;provider:string;url?:string};
async function optimizeImage(file:File):Promise<File>{
 if(!file.type.startsWith('image/')||typeof createImageBitmap==='undefined')return file;
 try{
  const bitmap=await createImageBitmap(file);
  const scale=Math.min(1,2400/Math.max(bitmap.width,bitmap.height));
  if(scale===1&&file.size<=1200000){bitmap.close();return file;}
  const canvas=document.createElement('canvas');canvas.width=Math.max(1,Math.round(bitmap.width*scale));canvas.height=Math.max(1,Math.round(bitmap.height*scale));
  const context=canvas.getContext('2d');if(!context){bitmap.close();return file;}
  context.drawImage(bitmap,0,0,canvas.width,canvas.height);bitmap.close();
  const blob=await new Promise<Blob|null>(resolve=>canvas.toBlob(resolve,'image/webp',0.84));
  if(!blob||blob.size>=file.size)return file;
  return new File([blob],file.name.replace(/\.[^.]+$/,'')+'.webp',{type:'image/webp',lastModified:Date.now()});
 }catch{return file;}
}
async function putR2(file:File,ticket:Ticket,onProgress:(n:number)=>void){
 if(!ticket.url)throw new Error('رابط التخزين غير متاح');
 await new Promise<void>((resolve,reject)=>{
  const req=new XMLHttpRequest();req.open('PUT',ticket.url!);req.setRequestHeader('Content-Type',file.type);req.setRequestHeader('If-None-Match','*');
  req.upload.onprogress=e=>{if(e.lengthComputable)onProgress(Math.floor(e.loaded/e.total*100));};
  req.onerror=()=>reject(new Error('تعذر رفع الملف إلى التخزين'));
  req.onload=()=>req.status>=200&&req.status<300||req.status===412?resolve():reject(new Error('فشل رفع الملف إلى التخزين'));
  req.send(file);
 });
}
async function putSupabase(file:File,ticket:Ticket,onProgress:(n:number)=>void){
 const base=new URL(process.env.NEXT_PUBLIC_SUPABASE_URL!);
 if(/^[a-z0-9]+\.supabase\.co$/.test(base.hostname))base.hostname=base.hostname.replace('.supabase.co','.storage.supabase.co');
 await new Promise<void>((resolve,reject)=>{
  const upload=new Upload(file,{endpoint:new URL('/storage/v1/upload/resumable/sign',base).href,headers:{'x-signature':ticket.token,apikey:process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!},metadata:{bucketName:'athari-direct',objectName:ticket.path,contentType:file.type,cacheControl:'0'},chunkSize:6*1024*1024,retryDelays:[0,1000,3000,5000,10000],uploadDataDuringCreation:true,storeFingerprintForResuming:false,removeFingerprintOnSuccess:true});
  upload.options.onProgress=(sent,total)=>onProgress(Math.floor(sent/Math.max(1,total)*100));
  upload.options.onError=()=>reject(new Error('تعذر رفع الملف إلى Supabase'));
  upload.options.onSuccess=()=>resolve();
  upload.start();
 });
}
export function MediaBulkUpload(){
 const [busy,setBusy]=useState(false),[progress,setProgress]=useState(0),[message,setMessage]=useState(''),[done,setDone]=useState(0),[total,setTotal]=useState(0);
 async function handle(files:FileList|null){
  if(!files?.length||busy)return;
  const selected=Array.from(files).slice(0,20);if(selected.reduce((sum,file)=>sum+file.size,0)>300000000){setMessage('إجمالي الملفات يتجاوز 300 ميجابايت في الدفعة الواحدة.');return;}setBusy(true);setDone(0);setTotal(selected.length);setProgress(0);setMessage('جاري تجهيز الملفات...');
  let completed=0;const failures:string[]=[];
  for(const original of selected){
   try{
    const file=await optimizeImage(original);
    if(file.size<1||file.size>50000000)throw new Error('الحجم يتجاوز 50 ميجابايت بعد التحسين');
    const ticketResult=await beginUpload(file.type,file.size);
    if('error' in ticketResult||!ticketResult.path||!ticketResult.provider)throw new Error(ticketResult.error||'تعذر بدء الرفع');
    const ticket:Ticket={path:ticketResult.path,token:ticketResult.token,provider:ticketResult.provider,url:ticketResult.url};
    const report=(n:number)=>setProgress(n);
    if(ticket.provider==='r2')await putR2(file,ticket,report);else if(ticket.provider==='supabase')await putSupabase(file,ticket,report);else throw new Error('مزود تخزين غير معروف');
    const result=await finishUpload(ticket.path,ticket.provider);if('error' in result||!result.id)throw new Error(result.error||'تعذر تسجيل الملف');
    completed++;
   }catch(error){failures.push(`${original.name}: ${error instanceof Error?error.message:'فشل غير معروف'}`);}
   setDone(completed);setProgress(0);setMessage(`تم رفع ${completed} من ${selected.length} ملفات.`);
  }
  setBusy(false);
  setMessage(failures.length?`اكتمل رفع ${completed} من ${selected.length}. تعذر رفع: ${failures.join('؛ ')}`:`تم رفع ${completed} ملفًا بنجاح. حدّث الصفحة لعرضها.`);
 }
 return <section className="m-card m-form"><h2>رفع ملفات متعددة</h2><p>يمكن اختيار حتى 20 ملفًا في المرة الواحدة. تُحسّن الصور إلى WebP عند دعم المتصفح، ويُرفع كل ملف على حدة بحد أقصى 50 ميجابايت بعد التحسين.</p><label>اختيار الملفات<input type="file" multiple accept="image/jpeg,image/png,image/webp,application/pdf,audio/mpeg,audio/mp4,audio/wav,audio/x-wav,video/mp4,video/webm" disabled={busy} onChange={e=>{void handle(e.target.files);e.currentTarget.value='';}}/></label>{busy&&<><p>الملف {Math.min(done+1,total)} من {total} — {progress}%</p><progress max={100} value={progress}/></>}{message&&<p role="status" aria-live="polite">{message}</p>}</section>;
}
