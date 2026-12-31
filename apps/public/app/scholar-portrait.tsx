'use client';
import Image from 'next/image';
import {useState} from 'react';

const FALLBACK='/sheikh-imam-home.webp';
// The original approved portrait is bundled; an expired or unavailable signed
// media URL must never leave an empty frame.
export function ScholarPortrait({src,alt,className,priority=false}:{src?:string;alt:string;className?:string;priority?:boolean}){
 const [failed,setFailed]=useState<string>();
 const picture=src&&failed!==src?src:FALLBACK;
 return <Image src={picture} alt={alt} fill unoptimized sizes="(max-width: 760px) 85vw, 480px"
  loading={priority?'eager':'lazy'} fetchPriority={priority?'high':'auto'} className={className}
  onError={()=>{if(picture!==FALLBACK)setFailed(picture);}}/>;
}
