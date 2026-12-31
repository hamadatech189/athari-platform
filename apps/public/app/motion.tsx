'use client';
import {usePathname} from 'next/navigation';
import {useEffect} from 'react';
import {Engagement} from './engagement';
import type {ReactNode} from 'react';
export function MotionPage({children}:{children:ReactNode}){
 const path=usePathname();
 useEffect(()=>{
  if(typeof window==='undefined'||!('IntersectionObserver' in window)||window.matchMedia('(prefers-reduced-motion: reduce)').matches)return;
  const observer=new IntersectionObserver(entries=>{
   for(const entry of entries)if(entry.isIntersecting){entry.target.classList.add('ath-in-view');observer.unobserve(entry.target);}
  },{threshold:.08,rootMargin:'0px 0px -30px 0px'});
  const nodes=document.querySelectorAll('.ath-home .section-block,.ath-home .ath-home-shortcuts,.heritage-section-intro,.section-grid > .section-card,.edu-video-grid > .edu-video-card');
  nodes.forEach(el=>{const rect=el.getBoundingClientRect();if(rect.top>window.innerHeight){el.classList.add('ath-reveal-ready');observer.observe(el);}});
  return ()=>observer.disconnect();
 },[path]);
 return <div className="p81-page" key={path}><Engagement kind="visit" target="site"/>{children}</div>;
}
