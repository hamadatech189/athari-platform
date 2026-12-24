'use client';
import {useMemo,useState} from 'react';
import Link from 'next/link';
type Saved={id:string;kind:string;title:string;slug:string;summary:string|null};
const section=(kind:string)=>({book:'books',transcript:'transcripts',clip:'clips',fatwa:'fatwas'} as Record<string,string>)[kind]??kind;
const labels:Record<string,string>={book:'كتب',transcript:'تفريغات',audio:'صوتيات',video:'مرئيات',clip:'مقاطع',fatwa:'فتاوى',series:'سلاسل'};
export function SavedMaterials({items}:{items:Saved[]}){
 const [query,setQuery]=useState('');
 const [kind,setKind]=useState('all');
 const kinds=useMemo(()=>[...new Set(items.map(x=>x.kind))], [items]);
 const filtered=useMemo(()=>items.filter(x=>(kind==='all'||x.kind===kind)&&(!query.trim()||`${x.title} ${x.summary??''}`.toLocaleLowerCase('ar').includes(query.trim().toLocaleLowerCase('ar')))),[items,kind,query]);
 return <section className="ath-library-saved">
  <div className="ath-library-saved-head"><div><span className="eyebrow">موادك المختارة</span><h2>المفضلة</h2><p className="muted">{filtered.length} من {items.length} مادة محفوظة</p></div>
   <label className="ath-library-search">ابحث في مكتبتك<input type="search" value={query} onChange={e=>setQuery(e.target.value)} placeholder="عنوان الكتاب أو الدرس..."/></label>
  </div>
  <div className="ath-library-filters" aria-label="تصفية المواد المحفوظة">
   <button type="button" aria-pressed={kind==='all'} onClick={()=>setKind('all')}>الكل ({items.length})</button>
   {kinds.map(k=><button type="button" key={k} aria-pressed={kind===k} onClick={()=>setKind(k)}>{labels[k]??k} ({items.filter(x=>x.kind===k).length})</button>)}
  </div>
  {filtered.length?<div className="ath-library-saved-grid">{filtered.map(item=><article key={item.id}>
   <span>{labels[item.kind]??'مادة علمية'}</span><h3><Link href={`/${section(item.kind)}/~${item.id}`}>{item.title}</Link></h3>
   {item.summary&&<p>{item.summary}</p>}
  </article>)}</div>:<p className="ath-library-empty">{items.length?'لا توجد نتائج مطابقة لبحثك. جرّب كلمة أخرى أو غيّر نوع المادة.':'لم تحفظ مواد بعد. تصفح المكتبة وأضف ما تريد الرجوع إليه.'}</p>}
 </section>;
}
