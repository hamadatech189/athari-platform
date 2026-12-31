'use client';

import Link from 'next/link';
import {usePathname} from 'next/navigation';
import {useMemo, useState} from 'react';
import {Home,Library,Headphones,Video,BookOpen,FileText,Layers,Clapperboard,MessageCircleQuestion,Image,FolderTree,Tag,GraduationCap,ClipboardCheck,Users,ChartNoAxesCombined,Megaphone,Bell,Inbox,Radio,ShieldCheck,KeyRound,History,Settings,MonitorCog,Search,ChevronDown,ScrollText,Award,UserRoundCheck,Heart,MessageCircle,FileChartColumn,SlidersHorizontal} from 'lucide-react';

type NavigationGroup={title:string;items:[string,string,string?][]};

const symbols={
 '/secure-panel':Home,'/content':Library,'/audio':Headphones,'/video':Video,'/books':BookOpen,
 '/transcripts':FileText,'/series':Layers,'/clips':Clapperboard,'/benefits':ScrollText,'/fatwas':MessageCircleQuestion,'/media':Image,
 '/categories':FolderTree,'/tags':Tag,'/courses':GraduationCap,'/assessments':ClipboardCheck,'/certificates':Award,
 '/users':Users,'/reports':ChartNoAxesCombined,'/announcements':Megaphone,'/push-broadcast':Bell,
 '/fatwa-inbox':Inbox,'/live-events':Radio,'/administrators':ShieldCheck,'/roles':KeyRound,
 '/audit-logs':History,'/settings':Settings,'/operations':MonitorCog,'/course-students':UserRoundCheck,
 '/course-enrollments':ClipboardCheck,'/education-reports':FileChartColumn,'/member-settings':SlidersHorizontal,
 '/rewards-settings':Heart,'/community':MessageCircle,'/admin-notifications':Bell,'/education-settings':Settings,
} as const;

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
    <Search size={17} aria-hidden="true"/>
    <input type="search" value={query} onChange={event=>setQuery(event.target.value)} placeholder="ابحث عن قسم..." aria-label="ابحث في أقسام لوحة التحكم"/>
    {query&&<button type="button" onClick={()=>setQuery('')} aria-label="مسح البحث">×</button>}
   </label>
   <nav aria-label="أقسام الإدارة" className="manage-group-list">
    {visible.map(group=>{
     const groupActive=group.items.some(([href])=>pathname===href||pathname.startsWith(href+'/'));
     const isCollapsed=!normalized&&(collapsed[group.title]??!groupActive);
     return <section className="manage-nav-group" key={group.title}>
      <button type="button" className="manage-nav-group-title" aria-expanded={!isCollapsed} onClick={()=>setCollapsed(current=>({...current,[group.title]:!(current[group.title]??!groupActive)}))}>
       <span>{group.title}</span><ChevronDown size={15} aria-hidden="true" className={isCollapsed?'nav-chevron':'nav-chevron is-open'}/>
      </button>
      {!isCollapsed&&<div className="manage-nav-group-links">
       {group.items.map(([href,label])=>{
        const active=pathname===href||(href!=='/secure-panel'&&pathname.startsWith(href+'/'));
        const Icon=symbols[href as keyof typeof symbols]??FileText;
        return <Link key={href} href={href} aria-current={active?'page':undefined} className={active?'is-active':''} onClick={()=>{close();setCollapsed({});}}>
         <span className="manage-nav-symbol" aria-hidden="true"><Icon size={18} strokeWidth={1.65}/></span><span>{label}</span>{active&&<span className="manage-nav-active-dot" aria-hidden="true"/>}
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
