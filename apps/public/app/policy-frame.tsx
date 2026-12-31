import './policy.css';
import type {ReactNode} from 'react';
import Link from 'next/link';
import {Header,Footer} from './site-chrome';
export function PolicyFrame({title,children}:{title:string;children:ReactNode}){return <><Header/><main id="main" className="shell section-block royal-inner-page"><article className="panel royal-policy-page"><h1>{title}</h1><div className="policy-body">{children}</div><p><Link href="/contact">التواصل مع إدارة المنصة</Link></p></article></main><Footer/></>;}
