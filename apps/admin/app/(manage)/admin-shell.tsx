'use client';
import {useCallback,useEffect,useRef,useState,type ReactNode} from 'react';
import {useModalFocus} from '@athari/shared/overlay';
import {usePathname} from 'next/navigation';
import {Breadcrumbs,DeveloperCredit} from '@athari/shared/ui';
import {PanelRightOpen,PanelRightClose,Menu,X} from 'lucide-react';
import {AdminNavigation} from './admin-navigation';
type Group={title:string;items:[string,string,string?][]};
export function AdminShell({navigation,brand,account,theme,notifications,logout,children}:{navigation:Group[];brand:ReactNode;account:ReactNode;theme:ReactNode;notifications?:ReactNode;logout:ReactNode;children:ReactNode}){
 const pathname=usePathname();
 const [collapsed,setCollapsed]=useState(false);
 const [mobileOpen,setMobileOpen]=useState(false);
 const panel=useRef<HTMLElement>(null);
 const toggle=useRef<HTMLButtonElement>(null);
 const active=navigation.flatMap(g=>g.items.map(x=>({group:g.title,href:x[0],label:x[1]}))).filter(x=>pathname===x.href||pathname.startsWith(x.href+'/')).sort((a,b)=>b.href.length-a.href.length)[0];
 const close=useCallback(()=>setMobileOpen(false),[]);
 const [lastPath,setLastPath]=useState(pathname);
 if(lastPath!==pathname){setLastPath(pathname);if(mobileOpen)setMobileOpen(false);}
 useModalFocus(mobileOpen,panel,close,toggle);
 useEffect(()=>{
  const mq=window.matchMedia('(min-width: 901px)');
  const changed=()=>{if(mq.matches)close();};
  mq.addEventListener('change',changed);
  return()=>mq.removeEventListener('change',changed);
 },[close]);
 return <div className="manage-shell phase2-admin-shell" data-collapsed={collapsed} data-nav-open={mobileOpen}>
  <header className="phase2-admin-toolbar">
   <button ref={toggle} type="button" className="phase2-admin-mobile-trigger" aria-label="فتح قائمة الإدارة" aria-expanded={mobileOpen} aria-controls="phase2-admin-sidebar" onClick={()=>setMobileOpen(v=>!v)}><Menu size={20} aria-hidden="true"/></button>
   <button type="button" className="phase2-admin-desktop-trigger" aria-label={collapsed?'إظهار القائمة الجانبية':'طي القائمة الجانبية'} aria-expanded={!collapsed} aria-controls="phase2-admin-sidebar" onClick={()=>setCollapsed(v=>!v)}>{collapsed?<PanelRightOpen size={20} aria-hidden="true"/>:<PanelRightClose size={20} aria-hidden="true"/>}</button>
   <div className="phase2-admin-toolbar-title"><small>تراث الشيخ إمام · مركز الإدارة</small><strong>{active?.label??'مركز الإدارة'}</strong></div>
   <div className="phase2-admin-toolbar-tools">{theme}{notifications}{account}</div>
  </header>
  {mobileOpen&&<button type="button" aria-label="إغلاق خلفية القائمة" className="phase2-admin-backdrop" onClick={close}/>}
  <aside id="phase2-admin-sidebar" ref={panel} role={mobileOpen?'dialog':undefined} tabIndex={mobileOpen?-1:undefined} aria-modal={mobileOpen||undefined} className="manage-nav phase2-admin-sidebar" aria-label="القائمة الجانبية للإدارة">
   <div className="phase2-admin-sidebar-top">{brand}<button type="button" className="phase2-admin-mobile-close" aria-label="إغلاق القائمة" onClick={close}><X size={20} aria-hidden="true"/></button></div>
   <AdminNavigation groups={navigation} onNavigate={close}/>
   <div className="phase2-admin-logout">{logout}</div>
  </aside>
  <main className="manage-main phase2-admin-content" id="main">
   <Breadcrumbs items={[{label:'الإدارة',href:'/secure-panel'},{label:active?.label??'الصفحة الحالية'}]}/>
   {children}
   <footer className="royal-admin-footer"><span>مركز إدارة تراث الشيخ إمام بن علي الأثري</span><DeveloperCredit/></footer>
  </main>
 </div>;
}
