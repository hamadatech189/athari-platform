'use client';
import {useState} from 'react';
import {useRouter} from 'next/navigation';
export function NotesEditor({contentId,initial}:{contentId:string;initial:string}){
 const router=useRouter();const [body,setBody]=useState(initial);const [busy,setBusy]=useState(false);const [message,setMessage]=useState('');
 async function save(){
  setBusy(true);setMessage('');
  try{const r=await fetch('/api/student-notes',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({content_id:contentId,body})});const result=await r.json();if(!r.ok)throw new Error(result.error??'تعذر الحفظ');setMessage('تم حفظ الملاحظة');router.refresh();}
  catch(e){setMessage(e instanceof Error?e.message:'تعذر الحفظ');}finally{setBusy(false);}
 }
 async function remove(){
  if(!window.confirm('هل تريد حذف هذه الملاحظة نهائيًا؟'))return;
  setBusy(true);setMessage('');
  try{const r=await fetch('/api/student-notes?content_id='+encodeURIComponent(contentId),{method:'DELETE'});const result=await r.json();if(!r.ok)throw new Error(result.error??'تعذر الحذف');setMessage('تم حذف الملاحظة');router.refresh();}
  catch(e){setMessage(e instanceof Error?e.message:'تعذر الحذف');}finally{setBusy(false);}
 }
 return <div className="auth-form">
  <label>نص الملاحظة<textarea value={body} onChange={e=>setBody(e.target.value)} rows={5} maxLength={4000} required style={{width:'100%',padding:12,background:'var(--surface)',color:'var(--text)',border:'1px solid var(--line)',borderRadius:9}}/></label>
  <div className="auth-links"><button type="button" disabled={busy||!body.trim()||body.trim().length>4000} onClick={()=>void save()}>حفظ الملاحظة</button><button type="button" disabled={busy} onClick={()=>void remove()}>حذف الملاحظة</button></div>
  {message&&<p role="status">{message}</p>}
 </div>;
}
