'use client';
import {useEffect,useRef,useState,type ReactNode} from 'react';
import {usePathname} from 'next/navigation';
import {Breadcrumbs} from '@athari/shared/ui';
import {AdminNavigation} from './admin-navigation';
type Group={title:string;items:[string,string,string?][]};
export function AdminShell({navigation,brand,account,theme,notifications,logout,children}:{navigation:Group[];brand:ReactNode;account:ReactNode;theme:ReactNode;notifications?:ReactNode;logout:ReactNode;children:ReactNode}){
 const pathname=usePathname();
 const [collapsed,setCollapsed]=useState(false);
 const [mobileOpen,setMobileOpen]=useState(false);
 const panel=useRef<HTMLElement>(null);
 const toggle=useRef<HTMLButtonElement>(null);
 const active=navigation.flatMap(g=>g.items.map(x=>({group:g.title,href:x[0],label:x[1]}))).filter(x=>pathname===x.href||pathname.startsWith(x.href+'/')).sort((a,b)=>b.href.length-a.href.length)[0];
 useEffect(()=>{
  if(!mobileOpen)return;
  const trigger=toggle.current;
  const old=document.body.style.overflow;document.body.style.overflow='hidden';
  const targets=()=>Array.from(panel.current?.querySelectorAll<HTMLElement>('button:not([disabled]),input:not([disabled]),a[href]')??[]).filter(x=>x.getClientRects().length>0);
  targets()[0]?.focus();
  const handle=(event:KeyboardEvent)=>{
   if(event.key==='Escape')setMobileOpen(false);
   if(event.key==='Tab'){
    const nodes=targets(),first=nodes[0],last=nodes.at(-1);
    if(event.shiftKey&&document.activeElement===first){event.preventDefault();last?.focus();}
    else if(!event.shiftKey&&document.activeElement===last){event.preventDefault();first?.focus();}
   }
  };
  window.addEventListener('keydown',handle);
  return()=>{document.body.style.overflow=old;window.removeEventListener('keydown',handle);trigger?.focus();};
 },[mobileOpen]);
 const close=()=>setMobileOpen(false);
 return <div className="manage-shell phase2-admin-shell" data-collapsed={collapsed} data-nav-open={mobileOpen}>
  <header className="phase2-admin-toolbar">
   <button ref={toggle} type="button" className="phase2-admin-mobile-trigger" aria-label="فتح قائمة الإدارة" aria-expanded={mobileOpen} aria-controls="phase2-admin-sidebar" onClick={()=>setMobileOpen(v=>!v)}>☰</button>
   <button type="button" className="phase2-admin-desktop-trigger" aria-label={collapsed?'إظهار القائمة الجانبية':'طي القائمة الجانبية'} aria-expanded={!collapsed} aria-controls="phase2-admin-sidebar" onClick={()=>setCollapsed(v=>!v)}>☰</button>
   <div className="phase2-admin-toolbar-title"><small>لوحة إدارة المنصة</small><strong>{active?.label??'مركز الإدارة'}</strong></div>
   <div className="phase2-admin-toolbar-tools">{theme}{notifications}{account}</div>
  </header>
  {mobileOpen&&<button type="button" aria-label="إغلاق خلفية القائمة" className="phase2-admin-backdrop" onClick={close}/>}
  <aside id="phase2-admin-sidebar" ref={panel} role={mobileOpen?'dialog':undefined} aria-modal={mobileOpen||undefined} className="manage-nav phase2-admin-sidebar" aria-label="القائمة الجانبية للإدارة">
   <div className="phase2-admin-sidebar-top">{brand}<button type="button" className="phase2-admin-mobile-close" aria-label="إغلاق القائمة" onClick={close}>×</button></div>
   <AdminNavigation groups={navigation} onNavigate={close}/>
   <div className="phase2-admin-logout">{logout}</div>
  </aside>
  <main className="manage-main phase2-admin-content" id="main">
   <Breadcrumbs items={[{label:'الإدارة',href:'/secure-panel'},{label:active?.label??'الصفحة الحالية'}]}/>
   {children}
  </main>
 </div>;
}
