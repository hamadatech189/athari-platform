'use client';
import Link from 'next/link';
import {useCallback,useEffect,useState,type FormEvent} from 'react';

type Saved={id:string;kind:string;title:string;slug:string;summary:string|null};
type ListItem=Saved&{position:number};
type LibraryList={id:string;name:string;description:string;created_at:string;items:ListItem[]};
type MediaItem={content_id:string;position_seconds:number;duration_seconds:number|null;updated_at:string;content:Saved};
const section=(kind:string)=>({book:'books',transcript:'transcripts',clip:'clips',fatwa:'fatwas'} as Record<string,string>)[kind]??kind;
const href=(item:Saved)=>`/${section(item.kind)}/${encodeURIComponent(item.slug)}`;
const time=(value:number)=>`${Math.floor(value/60)}:${String(Math.floor(value%60)).padStart(2,'0')}`;

export function LibraryWorkspace({favorites}:{favorites:Saved[]}){
 const [lists,setLists]=useState<LibraryList[]>([]);
 const [media,setMedia]=useState<MediaItem[]>([]);
 const [name,setName]=useState('');
 const [description,setDescription]=useState('');
 const [selectedList,setSelectedList]=useState('');
 const [selectedContent,setSelectedContent]=useState(favorites[0]?.id??'');
 const [message,setMessage]=useState('');
 const [busy,setBusy]=useState(false);
 const load=useCallback(async()=>{
  const [a,b]=await Promise.all([
   fetch('/api/library-lists',{cache:'no-store'}),
   fetch('/api/media-progress',{cache:'no-store'})
  ]);
  if(!a.ok||!b.ok)throw new Error('تعذر تحديث المكتبة الشخصية.');
  const [listData,mediaData]=await Promise.all([a.json(),b.json()]);
  return {
   lists:Array.isArray(listData.lists)?listData.lists as LibraryList[]:[],
   media:Array.isArray(mediaData.items)?mediaData.items as MediaItem[]:[]
  };
 },[]);
 const refresh=useCallback(async()=>{
  try{
   const data=await load();
   setLists(data.lists);
   setMedia(data.media);
  }catch{setMessage('تعذر تحديث المكتبة الشخصية.');}
 },[load]);
 useEffect(()=>{
  let active=true;
  void load().then(data=>{
   if(!active)return;
   setLists(data.lists);
   setMedia(data.media);
  }).catch(()=>{if(active)setMessage('تعذر تحديث المكتبة الشخصية.');});
  return()=>{active=false;};
 },[load]);
 const selectedContentId=favorites.some(item=>item.id===selectedContent)?selectedContent:(favorites[0]?.id??'');
 async function createList(event:FormEvent<HTMLFormElement>){
  event.preventDefault();if(busy)return;setBusy(true);setMessage('');
  try{const r=await fetch('/api/library-lists',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({name,description})});const d=await r.json();if(!r.ok)throw new Error(d.error||'تعذر إنشاء القائمة');setName('');setDescription('');setSelectedList(d.list.id);await refresh();setMessage('تم إنشاء القائمة.');}
  catch(e){setMessage(e instanceof Error?e.message:'تعذر إنشاء القائمة.');}finally{setBusy(false);}
 }
 async function addToList(event:FormEvent<HTMLFormElement>){
  event.preventDefault();if(!selectedList||!selectedContentId||busy)return;setBusy(true);setMessage('');
  try{const r=await fetch(`/api/library-lists/${selectedList}/items`,{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({content_id:selectedContentId})});const d=await r.json();if(!r.ok)throw new Error(d.error||'تعذر إضافة المادة');await refresh();setMessage('تمت إضافة المادة إلى القائمة.');}
  catch(e){setMessage(e instanceof Error?e.message:'تعذر إضافة المادة.');}finally{setBusy(false);}
 }
 async function removeItem(listId:string,contentId:string){
  if(busy)return;setBusy(true);setMessage('');
  try{const r=await fetch(`/api/library-lists/${listId}/items`,{method:'DELETE',headers:{'Content-Type':'application/json'},body:JSON.stringify({content_id:contentId})});if(!r.ok)throw new Error('تعذر إزالة المادة');await refresh();setMessage('تمت إزالة المادة من القائمة.');}
  catch(e){setMessage(e instanceof Error?e.message:'تعذر إزالة المادة.');}finally{setBusy(false);}
 }
 async function editList(list:LibraryList){
  if(busy)return;
  const nextName=window.prompt('اسم القائمة الجديد',list.name);
  if(nextName===null)return;
  const nextDescription=window.prompt('وصف القائمة الجديد',list.description);
  if(nextDescription===null)return;
  if(!nextName.trim()||nextName.trim().length>80||nextDescription.trim().length>300){setMessage('اسم القائمة أو الوصف غير صالح.');return;}
  setBusy(true);setMessage('');
  try{
   const r=await fetch(`/api/library-lists/${list.id}`,{method:'PATCH',headers:{'Content-Type':'application/json'},body:JSON.stringify({name:nextName.trim(),description:nextDescription.trim()})});
   const data=await r.json();if(!r.ok)throw new Error(data.error||'تعذر تعديل القائمة');
   await refresh();setMessage('تم تحديث بيانات القائمة.');
  }catch(e){setMessage(e instanceof Error?e.message:'تعذر تعديل القائمة.');}finally{setBusy(false);}
 }
 async function removeList(id:string){
  if(busy||!window.confirm('هل تريد حذف هذه القائمة وكل العناصر المحفوظة داخلها؟'))return;setBusy(true);setMessage('');
  try{const r=await fetch(`/api/library-lists/${id}`,{method:'DELETE'});if(!r.ok)throw new Error('تعذر حذف القائمة');await refresh();setMessage('تم حذف القائمة.');}
  catch(e){setMessage(e instanceof Error?e.message:'تعذر حذف القائمة.');}finally{setBusy(false);}
 }
 return <div className="athari-library-workspace">
  <section className="athari-library-panel">
   <div><span className="eyebrow">تنظيم المحتوى</span><h2>قوائمك المخصصة</h2><p className="muted">أنشئ قوائم خاصة بك واجمع فيها الكتب والدروس والفتاوى المحفوظة.</p></div>
   <form className="athari-library-form" onSubmit={createList}>
    <label>اسم القائمة<input value={name} onChange={e=>setName(e.target.value)} maxLength={80} required placeholder="مثال: أبدأ بها لاحقًا"/></label>
    <label>وصف مختصر <input value={description} onChange={e=>setDescription(e.target.value)} maxLength={300} placeholder="اختياري"/></label>
    <button type="submit" disabled={busy||!name.trim()}>إنشاء قائمة</button>
   </form>
   {lists.length>0&&<form className="athari-library-form athari-library-add" onSubmit={addToList}>
    <label>القائمة<select value={selectedList} onChange={e=>setSelectedList(e.target.value)} required><option value="">اختر قائمة</option>{lists.map(x=><option key={x.id} value={x.id}>{x.name}</option>)}</select></label>
    <label>المادة المحفوظة<select value={selectedContentId} onChange={e=>setSelectedContent(e.target.value)} required><option value="">اختر مادة من المفضلة</option>{favorites.map(x=><option key={x.id} value={x.id}>{x.title}</option>)}</select></label>
    <button type="submit" disabled={busy||!favorites.length||!selectedList||!selectedContentId}>إضافة إلى القائمة</button>
   </form>}
   {!favorites.length&&lists.length>0&&<p className="muted">أضف مواد إلى المفضلة أولًا حتى تتمكن من إدراجها في قوائمك.</p>}
   {lists.length===0&&<p className="muted">لم تنشئ قوائم بعد.</p>}
   <div className="athari-library-lists">{lists.map(list=><article className="athari-library-list" key={list.id}>
    <div className="athari-library-list-head"><div><h3>{list.name}</h3>{list.description&&<p>{list.description}</p>}<small>{list.items.length} مادة</small></div><div><button type="button" disabled={busy} onClick={()=>void editList(list)}>تعديل القائمة</button> <button type="button" className="athari-library-danger" disabled={busy} onClick={()=>void removeList(list.id)}>حذف القائمة</button></div></div>
    {list.items.length>0?<ul>{list.items.map(item=><li key={item.id}><Link href={href(item)}>{item.title}</Link><button type="button" aria-label={`إزالة ${item.title}`} disabled={busy} onClick={()=>void removeItem(list.id,item.id)}>إزالة</button></li>)}</ul>:<p className="muted">القائمة فارغة حاليًا.</p>}
   </article>)}</div>
  </section>
  <section className="athari-library-panel">
   <span className="eyebrow">متابعة نشاطك</span><h2>استكمال الاستماع والمشاهدة</h2>
   {media.length?<div className="athari-media-progress">{media.map(item=><article key={item.content_id}>
    <div><Link href={href(item.content)}>{item.content.title}</Link><small>{item.content.kind==='video'?'مرئيات':'صوتيات'} · {time(Number(item.position_seconds)||0)}{item.duration_seconds?` / ${time(Number(item.duration_seconds))}`:''}</small></div>
    <progress value={Number(item.position_seconds)||0} max={Math.max(1,Number(item.duration_seconds)||1)}/>
   </article>)}</div>:<p className="muted">سيظهر هنا تقدم استماعك ومشاهدتك بعد تشغيل مواد وأنت مسجل الدخول.</p>}
  </section>
  {message&&<p className="athari-library-message" role="status" aria-live="polite">{message}</p>}
 </div>;
}
