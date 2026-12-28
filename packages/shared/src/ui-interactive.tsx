'use client';
import {useEffect,useRef,useState,type ReactNode} from 'react';
import {Button} from './ui';

export function Dialog({title,children,open,onClose}:{title:string;children:ReactNode;open:boolean;onClose:()=>void}){
 const ref=useRef<HTMLDialogElement>(null);
 const heading=useRef<HTMLHeadingElement>(null);
 useEffect(()=>{const dialog=ref.current;if(!dialog)return;if(open&&!dialog.open){dialog.showModal();heading.current?.focus();}else if(!open&&dialog.open){dialog.close();}},[open]);
 return <dialog ref={ref} className="ath-ui-dialog" aria-label={title} onCancel={e=>{e.preventDefault();onClose();}} onClose={onClose} onClick={e=>{if(e.target===e.currentTarget)onClose();}}>
  <section><header><h2 ref={heading} tabIndex={-1}>{title}</h2><Button tone="quiet" aria-label="إغلاق" onClick={onClose}>×</Button></header>{children}</section>
 </dialog>;
}
export function ConfirmSubmit({label,title,description}:{label:string;title:string;description:string}){
 const [open,setOpen]=useState(false);
 const trigger=useRef<HTMLButtonElement>(null);
 return <><Button ref={trigger} tone="danger" onClick={()=>setOpen(true)}>{label}</Button><Dialog title={title} open={open} onClose={()=>setOpen(false)}><p>{description}</p><div className="ath-ui-dialog-actions"><Button tone="secondary" onClick={()=>setOpen(false)}>إلغاء</Button><Button tone="danger" onClick={()=>{setOpen(false);trigger.current?.form?.requestSubmit();}}>تأكيد</Button></div></Dialog></>;
}
