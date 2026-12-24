/* eslint-disable @next/next/no-img-element */
'use client';
import {useState} from 'react';
export function SymbolArt({kind}:{kind:string}){
 const paths:Record<string,string>={
  audio:'M8 21v-7a8 8 0 0 1 16 0v7M8 17H5v8h6v-8H8m16 0h3v8h-6v-8h3',
  video:'M4 7h24v18H4z M13 11l8 5-8 5z',
  clip:'M8 3h16v26H8z M13 12l7 4-7 4z',
  book:'M3 6q7-3 13 2 6-5 13-2v20q-7-3-13 2-6-5-13-2zM16 8v20',
  series:'M4 9l12-6 12 6-12 6z M4 15l12 6 12-6 M4 21l12 6 12-6',
  fatwa:'M6 4h20v20H14l-8 5z M11 11h10M11 16h7',
  transcript:'M7 3h14l5 5v21H7zM12 12h9M12 17h9M12 22h6',
  article:'M5 5h22v22H5z M9 11h14 M9 16h14 M9 21h9'
 };
 return <svg viewBox="0 0 32 32" fill="none" stroke="currentColor" strokeWidth="1.3" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d={paths[kind]??paths.book}/></svg>;
}
export function Art({kind,src}:{kind:string;src?:string|null}){
 const [failed,setFailed]=useState('');
 return <div className="c6-art" data-kind={kind}><SymbolArt kind={kind}/>{src&&failed!==src&&<img src={src} alt="" loading="lazy" decoding="async" onError={()=>setFailed(src)}/>}</div>;
}
