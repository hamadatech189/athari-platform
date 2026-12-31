'use server';
import {requirePermission} from '../../lib/access';
import {redirect} from 'next/navigation';
import {randomUUID} from 'node:crypto';
import {createClient} from '@supabase/supabase-js';
import {r2Config,signR2} from '../../lib/r2-sign.mjs';
function privileged(){const key=process.env.SUPABASE_SERVICE_ROLE_KEY;if(!key)throw new Error('Missing server credential');return createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!,key,{auth:{persistSession:false,autoRefreshToken:false}});}
const isR2=()=>process.env.STORAGE_PROVIDER==='r2';
const bucket='athari-direct';
const types:Record<string,string>={'image/jpeg':'jpg','image/png':'png','image/webp':'webp','application/pdf':'pdf','audio/mpeg':'mp3','audio/mp4':'m4a','audio/wav':'wav','audio/x-wav':'wav','video/mp4':'mp4','video/webm':'webm'};
export async function beginUpload(mime:string,size:number){
 const {c,user}=await requirePermission('media.manage');
 if(!Object.hasOwn(types,mime)||!Number.isSafeInteger(size)||size<1||size>50000000)return {error:'نوع الملف غير مدعوم أو حجمه أكبر من 50 ميجابايت.'};
 const path=`${user.id}/${randomUUID()}.${types[mime]}`;
 if(isR2()){
  try{const cfg=r2Config();const url=signR2({...cfg,path,method:'PUT',expires:900,headers:{'content-type':mime,'content-length':String(size),'if-none-match':'*'}});
   const {error}=await privileged().rpc('r2_reserve_upload',{p_user:user.id,p_bucket:cfg.bucket,p_path:path,p_mime:mime,p_bytes:size});
   if(error){console.error('R2_RESERVE',error.code);return {error:'تعذر حجز مساحة R2؛ راجع إعداد التخزين أو الحد المتاح.'};}
   return {provider:'r2' as const,path,token:'',url};
  }catch{ return {error:'إعداد R2 غير مكتمل.'}; }
 }
 const {data,error}=await c.storage.from(bucket).createSignedUploadUrl(path,{upsert:false});
 if(error||!data){console.error('UPLOAD_START',error?'storage_error':'empty_result');return {error:'تعذر بدء الرفع. تحقق من إعداد التخزين والصلاحيات.'};}
 return {provider:'supabase' as const,path,token:data.token,url:undefined};
}
export async function finishUpload(path:string,provider:string='supabase'){
 const {c,user}=await requirePermission('media.manage');
 if(provider==='r2'){
  if(!path.startsWith(user.id+'/')||!/^[-a-f0-9]+\/[-a-f0-9]+\.[a-z0-9]+$/.test(path))return {error:'مسار غير صالح'};
  try{const cfg=r2Config();const response=await fetch(signR2({...cfg,path,method:'HEAD',expires:60}),{method:'HEAD',cache:'no-store',redirect:'error',signal:AbortSignal.timeout(15000)});
   const size=Number(response.headers.get('content-length')),mime=response.headers.get('content-type')??'';
   if(!response.ok||!Number.isSafeInteger(size)||size<1||size>50000000||!Object.hasOwn(types,mime))return {error:'لم يتم التحقق من الملف في R2؛ أعد المحاولة.'};
   const {data,error}=await privileged().rpc('r2_finish_upload',{p_user:user.id,p_bucket:cfg.bucket,p_path:path,p_mime:mime,p_bytes:size});
   if(error||typeof data!=='string'){console.error('R2_FINISH',error?.code);return {error:'تعذر تسجيل الملف في قاعدة البيانات.'};}return {id:data};
  }catch{return {error:'تعذر التحقق من R2؛ أعد المحاولة.'};}
 }
 if(provider!=='supabase')return {error:'مزود غير صالح'};
 const {data,error}=await c.rpc('register_direct_asset',{p_path:path});
 if(error||typeof data!=='string'){console.error('UPLOAD_FINISH',error?.code??'empty_result');return {error:'تعذر تسجيل الملف. راجع سجل Terminal.'};}
 return {id:data};
}

export async function processingStatus(id:string,retry=false){
 const {c}=await requirePermission('media.manage');
 if(!/^[0-9a-f-]{36}$/i.test(id))return {error:'معرف ملف غير صالح'};
 const {data,error}=await c.rpc('media_job_status',{p_asset:id,p_retry:retry});
 if(error||typeof data!=='string'){console.error('MEDIA_STATUS',error?.code);return {error:'تعذر متابعة المعالجة'};}
 return {status:data};
}

export async function retryMediaJob(form:FormData){
 const result=await processingStatus(String(form.get('id')??''),true);
 redirect('error' in result?'/media?error=database':'/media?ok=1');
}

async function educationIdentity(){const {requireAdmin,can}=await import('../../lib/access');const a=await requireAdmin();if(!['courses.manage','assessments.manage','certificates.manage'].some(p=>can(a,p)))redirect('/denied');return a;}
export async function beginEducationUpload(mime:string,size:number){
 const {c,user}=await educationIdentity();if(!Object.hasOwn(types,mime)||!Number.isSafeInteger(size)||size<1||size>50000000)return {error:'نوع غير مدعوم أو الحجم أكبر من 50 ميجابايت.'};
 const path=user.id+'/education-'+randomUUID()+'.'+types[mime];const {data,error}=await c.storage.from(bucket).createSignedUploadUrl(path,{upsert:false});if(error||!data)return {error:'تعذر بدء الرفع التعليمي.'};return {provider:'supabase' as const,path,token:data.token,url:undefined};
}
export async function finishEducationUpload(path:string,provider:string){
 const {c,user}=await educationIdentity();if(provider!=='supabase'||!path.startsWith(user.id+'/education-')||!/^[-a-f0-9]+\/education-[-a-f0-9]+\.[a-z0-9]+$/.test(path))return {error:'مسار غير صالح'};
 const {data:signed}=await c.storage.from(bucket).createSignedUrl(path,60);if(!signed?.signedUrl)return {error:'تعذر فتح الملف للتحقق.'};
 try{const r=await fetch(signed.signedUrl,{headers:{Range:'bytes=0-31'},cache:'no-store',signal:AbortSignal.timeout(10000),redirect:'error'});if(!r.ok)return {error:'تعذر التحقق من الملف.'};const reader=r.body?.getReader();if(!reader)return {error:'ملف فارغ'};const chunk=await reader.read();await reader.cancel();const b=Buffer.from(chunk.value??[]);const ext=path.split('.').pop();const head=b.subarray(0,12).toString('ascii');const valid=ext==='pdf'?head.startsWith('%PDF-'):ext==='png'?b.subarray(0,8).equals(Buffer.from([137,80,78,71,13,10,26,10])):ext==='jpg'?b[0]===255&&b[1]===216&&b[2]===255:ext==='webp'?head.startsWith('RIFF')&&head.slice(8)==='WEBP':ext==='wav'?head.startsWith('RIFF')&&head.slice(8)==='WAVE':ext==='mp4'||ext==='m4a'?head.slice(4,8)==='ftyp':ext==='webm'?b.subarray(0,4).equals(Buffer.from([26,69,223,163])):ext==='mp3'?head.startsWith('ID3')||(b[0]===255&&(b[1]&224)===224):false;if(!valid)return {error:'محتوى الملف لا يطابق نوعه.'};}catch{return {error:'تعذر فحص الملف.'};}
 const {data,error}=await c.rpc('register_education_asset',{p_path:path});return error||typeof data!=='string'?{error:'تعذر تسجيل الملف التعليمي.'}:{id:data};
}
