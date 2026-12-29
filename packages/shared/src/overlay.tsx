'use client';

import {useCallback,useEffect,useId,useLayoutEffect,useRef,useState,type ReactNode,type RefObject} from 'react';
import {createPortal} from 'react-dom';

const tabbable = 'a[href],button:not([disabled]),input:not([disabled]):not([type=hidden]),select:not([disabled]),textarea:not([disabled]),[tabindex]:not([tabindex="-1"])';
function focusable(root:HTMLElement|null){return Array.from(root?.querySelectorAll<HTMLElement>(tabbable)??[]).filter(el=>el.getClientRects().length>0&&!el.closest('[inert]'));}

// A single lock manager covers nested overlays and restores previous inline values
// instead of losing the user's scroll state on a route change or a resize.
let locks=0;
let saved:{body:string;html:string}|undefined;
export function lockPageScroll(){
 if(locks++===0){saved={body:document.body.style.overflow,html:document.documentElement.style.overflow};document.body.style.overflow='hidden';document.documentElement.style.overflow='hidden';}
 let released=false;
 return()=>{if(released)return;released=true;if(--locks===0&&saved){document.body.style.overflow=saved.body;document.documentElement.style.overflow=saved.html;saved=undefined;}};
}
export function useModalFocus(open:boolean,root:RefObject<HTMLElement|null>,onClose:()=>void,trigger?:RefObject<HTMLElement|null>){
 useEffect(()=>{
  if(!open)return;
  const previous=trigger?.current??(document.activeElement instanceof HTMLElement?document.activeElement:null);
  const unlock=lockPageScroll();
  const node=root.current;
  const targets=()=>focusable(node);
  (targets()[0]??node)?.focus({preventScroll:true});
  const down=(e:KeyboardEvent)=>{
   if(e.key==='Escape'){e.preventDefault();onClose();}
   if(e.key!=='Tab')return;
   const items=targets(),first=items[0],last=items.at(-1);
   if(!first||!last){e.preventDefault();node?.focus();return;}
   if(!node?.contains(document.activeElement)){e.preventDefault();(e.shiftKey?last:first).focus();return;}
   if(e.shiftKey&&document.activeElement===first){e.preventDefault();last.focus();}
   else if(!e.shiftKey&&document.activeElement===last){e.preventDefault();first.focus();}
  };
  window.addEventListener('keydown',down);
  return()=>{unlock();window.removeEventListener('keydown',down);if(previous?.isConnected)previous.focus({preventScroll:true});};
 },[open,root,onClose,trigger]);
}

export function FloatingPopover({label,trigger,children,triggerClassName='',panelClassName='',width=320}:{label:string;trigger:ReactNode;children:ReactNode;triggerClassName?:string;panelClassName?:string;width?:number}){
 const [open,setOpen]=useState(false);
 const button=useRef<HTMLButtonElement>(null);
 const panel=useRef<HTMLDivElement>(null);
 const id=useId();
 const close=useCallback((restore=false)=>{setOpen(false);if(restore)button.current?.focus({preventScroll:true});},[]);
 useLayoutEffect(()=>{
  if(!open)return;
  const anchor=button.current,box=panel.current;if(!anchor||!box)return;
  const reposition=()=>{
   const rect=anchor.getBoundingClientRect();
   const viewport=document.documentElement.clientWidth;
   const height=window.visualViewport?.height??window.innerHeight;
   const gutter=12;
   const w=Math.min(width,Math.max(1,viewport-gutter*2));
   const rtl=getComputedStyle(anchor).direction==='rtl';
   const x=Math.max(gutter,Math.min(viewport-w-gutter,rtl?rect.right-w:rect.left));
   const below=Math.max(0,height-rect.bottom-2*gutter);
   const above=Math.max(0,rect.top-2*gutter);
   const placeAbove=below<180&&above>below;
   const cap=Math.max(64,placeAbove?above:below);
   box.style.width=w+'px';box.style.left=x+'px';box.style.maxHeight=Math.min(480,cap)+'px';
   if(placeAbove){box.style.top='auto';box.style.bottom=(height-rect.top+8)+'px';}
   else{box.style.bottom='auto';box.style.top=Math.max(gutter,rect.bottom+8)+'px';}
   box.style.visibility='visible';
  };
  reposition();
  const onPointer=(e:PointerEvent)=>{if(e.target instanceof Node&&!anchor.contains(e.target)&&!box.contains(e.target))close();};
  const onKey=(e:KeyboardEvent)=>{
   if(e.key==='Escape'){e.preventDefault();close(true);}
   if(e.key==='Tab'&&box.contains(document.activeElement)){
    const list=focusable(box);
    if((!e.shiftKey&&document.activeElement===list.at(-1))||(e.shiftKey&&document.activeElement===list[0])){e.preventDefault();close(true);}
   }
  };
  window.addEventListener('resize',reposition);window.addEventListener('scroll',reposition,true);
  window.visualViewport?.addEventListener('resize',reposition);
  window.visualViewport?.addEventListener('scroll',reposition);
  document.addEventListener('pointerdown',onPointer,true);window.addEventListener('keydown',onKey);
  (focusable(box)[0]??box).focus({preventScroll:true});
  return()=>{window.removeEventListener('resize',reposition);window.removeEventListener('scroll',reposition,true);window.visualViewport?.removeEventListener('resize',reposition);window.visualViewport?.removeEventListener('scroll',reposition);document.removeEventListener('pointerdown',onPointer,true);window.removeEventListener('keydown',onKey);};
 },[open,width,close]);
 return <>
  <button type="button" ref={button} className={triggerClassName} aria-label={label} aria-expanded={open} aria-controls={open?id:undefined} onClick={()=>open?close():setOpen(true)}>{trigger}</button>
  {open&&createPortal(<div ref={panel} id={id} tabIndex={-1} role="region" aria-label={label} className={'ath-floating-popover '+panelClassName} style={{visibility:'hidden'}} onClick={e=>{if((e.target as Element).closest('a[href]'))close();}}>{children}</div>,document.body)}
 </>;
}
