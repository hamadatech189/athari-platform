'use client';
import Image from 'next/image';
import {useState} from 'react';

const FALLBACK='/sheikh-imam-home.webp';
// Optimize the bundled portrait to the viewport; if the optimizer or an
// expiring remote media URL fails, the original approved portrait still works.
export function ScholarPortrait({src,alt,className,priority=false,sizes='(max-width: 760px) 65vw, (max-width: 1024px) 38vw, 480px'}:{src?:string;alt:string;className?:string;priority?:boolean;sizes?:string}){
 const [failed,setFailed]=useState<string>();
 const [rawFallback,setRawFallback]=useState(false);
 const picture=src&&failed!==src?src:FALLBACK;
 return <Image src={picture} alt={alt} fill unoptimized={picture!==FALLBACK||rawFallback} sizes={sizes}
  loading={priority?'eager':'lazy'} fetchPriority={priority?'high':'auto'} className={className}
  onError={()=>{if(picture!==FALLBACK)setFailed(picture);else if(!rawFallback)setRawFallback(true);}}/>;
}
