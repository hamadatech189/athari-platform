'use client';

import Link from 'next/link';
import {usePathname} from 'next/navigation';
import {useMemo, useState} from 'react';

type NavigationGroup={title:string;items:[string,string,string?][]};

const symbols:Record<string,string>={
 '/secure-panel':'⌂','/content':'▤','/audio':'♫','/video':'▷','/books':'▣',
 '/transcripts':'≡','/series':'۞','/clips':'◉','/fatwas':'؟','/media':'▧',
 '/categories':'▦','/tags':'#','/courses':'▥','/assessments':'✓','/grading':'✎',
 '/users':'♙','/reports':'▤','/announcements':'▱','/push-broadcast':'◌',
 '/fatwa-inbox':'✉','/live-events':'◉','/administrators':'♟','/roles':'⚙',
 '/audit-logs':'≋','/settings':'⚙','/operations':'⌘',
};

export function AdminNavigation({groups,onNavigate}:{groups:NavigationGroup[];onNavigate?:()=>void}){
 const pathname=usePathname();
 const [query,setQuery]=useState('');
 const [mobileOpen,setMobileOpen]=useState(false);
 const [collapsed,setCollapsed]=useState<Record<string,boolean>>({});
 const normalized=query.trim().toLocaleLowerCase('ar');
 const visible=useMemo(()=>groups.map(group=>({
  ...group,
  items:group.items.filter(([href,label])=>!normalized||label.toLocaleLowerCase('ar').includes(normalized)||href.includes(normalized))
 })).filter(group=>group.items.length>0),[groups,normalized]);
 const close=()=>{setMobileOpen(false);onNavigate?.();};
 return <>
  <button type="button" className="manage-mobile-toggle" aria-expanded={mobileOpen} aria-controls="manage-navigation-panel" onClick={()=>setMobileOpen(v=>!v)}>
   <span aria-hidden="true">{mobileOpen?'×':'☰'}</span>{mobileOpen?'إغلاق القائمة':'قائمة الأقسام'}
  </button>
  <div id="manage-navigation-panel" className={`manage-navigation-panel${mobileOpen?' is-open':''}`}>
   <label className="manage-nav-search">
    <span aria-hidden="true">⌕</span>
    <input type="search" value={query} onChange={event=>setQuery(event.target.value)} placeholder="ابحث عن قسم..." aria-label="ابحث في أقسام لوحة التحكم"/>
    {query&&<button type="button" onClick={()=>setQuery('')} aria-label="مسح البحث">×</button>}
   </label>
   <nav aria-label="أقسام الإدارة" className="manage-group-list">
    {visible.map(group=>{
     const groupActive=group.items.some(([href])=>pathname===href||pathname.startsWith(href+'/'));
     const isCollapsed=!normalized&&(collapsed[group.title]??!groupActive);
     return <section className="manage-nav-group" key={group.title}>
      <button type="button" className="manage-nav-group-title" aria-expanded={!isCollapsed} onClick={()=>setCollapsed(current=>({...current,[group.title]:!(current[group.title]??!groupActive)}))}>
       <span>{group.title}</span><span aria-hidden="true">{isCollapsed?'＋':'−'}</span>
      </button>
      {!isCollapsed&&<div className="manage-nav-group-links">
       {group.items.map(([href,label])=>{
        const active=pathname===href||(href!=='/secure-panel'&&pathname.startsWith(href+'/'));
        return <Link key={href} href={href} aria-current={active?'page':undefined} className={active?'is-active':''} onClick={()=>{close();setCollapsed({});}}>
         <span className="manage-nav-symbol" aria-hidden="true">{symbols[href]??'·'}</span><span>{label}</span>{active&&<span className="manage-nav-active-dot" aria-hidden="true"/>}
        </Link>;
       })}
      </div>}
     </section>;
    })}
    {!visible.length&&<p className="manage-nav-empty">لا توجد أقسام مطابقة لبحثك.</p>}
   </nav>
  </div>
 </>;
}
