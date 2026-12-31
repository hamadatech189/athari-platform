import {ExternalLink,BookOpen,AlertCircle} from 'lucide-react';
import {DEVELOPER,DEVELOPER_URL} from './index';
import type {ComponentPropsWithRef,HTMLAttributes,InputHTMLAttributes,ReactNode} from 'react';

export function DeveloperCredit({className=''}:{className?:string}){return <a href={DEVELOPER_URL} target="_blank" rel="noopener noreferrer" className={`ath-developer-credit ${className}`} aria-label={DEVELOPER+'، فتح الموقع الشخصي في علامة تبويب جديدة'}>{DEVELOPER}<ExternalLink size={13} aria-hidden="true"/></a>;}
type Tone='primary'|'secondary'|'quiet'|'danger';
export function Button({tone='primary',className='',type='button',...props}:ComponentPropsWithRef<'button'>&{tone?:Tone}){
 return <button type={type} className={`ath-ui-button ath-ui-button--${tone} ${className}`} {...props}/>;
}
export function Card({className='',...props}:HTMLAttributes<HTMLElement>){return <section className={`ath-ui-card ${className}`} {...props}/>;}
export function Field({label,hint,error,id,...props}:InputHTMLAttributes<HTMLInputElement>&{label:string;id:string;hint?:string;error?:string}){
 return <div className="ath-ui-field"><label htmlFor={id}>{label}</label><input id={id} aria-invalid={Boolean(error)} aria-describedby={[hint&&id+'-hint',error&&id+'-error'].filter(Boolean).join(' ')||undefined} {...props}/>{hint&&<small id={id+'-hint'}>{hint}</small>}{error&&<small id={id+'-error'} role="alert" className="ath-ui-error">{error}</small>}</div>;
}
export function SearchForm({action,label='البحث',value='',name='q'}:{action:string;label?:string;value?:string;name?:string}){
 return <form action={action} role="search" className="ath-ui-search"><label className="ath-ui-sr-only" htmlFor={name}>{label}</label><input id={name} name={name} type="search" defaultValue={value} placeholder={label} maxLength={200}/><Button type="submit">بحث</Button></form>;
}
export type Crumb={label:string;href?:string};
export function Breadcrumbs({items}:{items:Crumb[]}){return <nav aria-label="مسار التنقل" className="ath-ui-breadcrumbs"><ol>{items.map((item,i)=><li key={i}>{i>0&&<span aria-hidden="true">‹</span>}{item.href&&i!==items.length-1?<a href={item.href}>{item.label}</a>:<span aria-current={i===items.length-1?'page':undefined}>{item.label}</span>}</li>)}</ol></nav>;}
export function Tabs({items,label='التبويبات'}:{items:{href:string;label:string;active?:boolean}[];label?:string}){return <nav className="ath-ui-tabs" aria-label={label}>{items.map(item=><a key={item.href} href={item.href} aria-current={item.active?'page':undefined}>{item.label}</a>)}</nav>;}
export function Pagination({page,previous,next}:{page:number;previous?:string;next?:string}){return <nav aria-label="صفحات النتائج" className="ath-ui-pagination">{previous&&<a className="ath-ui-button ath-ui-button--secondary" href={previous}>السابق</a>}<span aria-current="page">صفحة {page.toLocaleString('ar-EG')}</span>{next&&<a className="ath-ui-button ath-ui-button--secondary" href={next}>التالي</a>}</nav>;}
export function Dropdown({title,children}:{title:string;children:ReactNode}){return <details className="ath-ui-dropdown"><summary>{title}<span aria-hidden="true">⌄</span></summary><div>{children}</div></details>;}
export function StateCard({title,description,children,error=false}:{title:string;description?:string;children?:ReactNode;error?:boolean}){return <Card className={`ath-ui-state ${error?'ath-ui-state--error':''}`} role={error?'alert':undefined}><span className="ath-ui-state-symbol" aria-hidden="true">{error?<AlertCircle size={25} strokeWidth={1.6}/>:<BookOpen size={25} strokeWidth={1.6}/>}</span><h2>{title}</h2>{description&&<p>{description}</p>}{children&&<div className="ath-ui-state-actions">{children}</div>}</Card>;}
export function LoadingSkeleton({label='جارٍ تحميل المحتوى…',count=3}:{label?:string;count?:number}){return <div className="ath-ui-loading" aria-busy="true" role="status"><p>{label}</p><div className="ath-ui-skeleton ath-ui-skeleton--title" aria-hidden="true"/><div className="ath-ui-skeleton-grid" aria-hidden="true">{Array.from({length:Math.min(8,Math.max(count,1))},(_,i)=><div className="ath-ui-skeleton ath-ui-skeleton--card" key={i}/>)}</div></div>;}
export function NotificationItem({title,description,timestamp,href,unread=false}:{title:string;description?:string;timestamp?:string;href?:string;unread?:boolean}){return <li className="ath-ui-notification" data-unread={unread||undefined}><span className="ath-ui-notification-dot" aria-label={unread?'غير مقروء':'مقروء'}/><div>{href?<a href={href}>{title}</a>:<strong>{title}</strong>}{description&&<p>{description}</p>}{timestamp&&<small>{timestamp}</small>}</div></li>;}
