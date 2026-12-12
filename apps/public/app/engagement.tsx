'use client';
import {useEffect} from 'react';
const sent=new Map<string,number>();
export function record(kind:string,target:string){const key=kind+':'+target,now=Date.now();if(now-(sent.get(key)??0)<60000)return;if(sent.size>200)sent.clear();sent.set(key,now);void fetch('/api/engagement',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({kind,target}),keepalive:true}).catch(()=>{});}
export function Engagement({kind,target}:{kind:string;target:string}){useEffect(()=>{record(kind,target);},[kind,target]);return null;}
