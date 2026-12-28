'use client';
import Link from 'next/link';
import {usePathname} from 'next/navigation';
export function PublicMainNavigation({links}:{links:readonly {href:string;label:string}[]}){
 const path=usePathname();
 return <nav className="shell ath-main-nav" aria-label="القائمة الرئيسية">{links.map(item=>{
 const active=path===item.href||(item.href!=='/'&&path.startsWith(item.href+'/'));
 return <Link key={item.href} href={item.href} aria-current={active?'page':undefined}>{item.label}</Link>;
 })}</nav>;
}
