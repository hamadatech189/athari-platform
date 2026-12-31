import type {ReactNode} from 'react';
import {StateCard} from './ui';
export function EditionStatus({code,title,description,children}:{code:string;title:string;description:string;children?:ReactNode}){
 return <main id="main" className="shell edition-status"><div style={{width:'min(100%,570px)'}}>
  <p className="edition-status-code" aria-hidden="true">{code}</p>
  <StateCard title={title} description={description} error={code!=='404'}>{children}</StateCard>
 </div></main>;
}
