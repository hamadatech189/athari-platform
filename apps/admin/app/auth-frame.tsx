import type { ReactNode } from 'react';
import Link from 'next/link';
import { Brand } from '@athari/shared/brand';
import { ThemeToggle } from '@athari/shared/theme-toggle';
import './auth.css';
export function AuthFrame({title,children}:{title:string;children:ReactNode}){
 return <main className="admin-auth-stage admin-auth-compact-stage" id="main">
  <div className="admin-auth-card admin-auth-compact-card">
   <section className="admin-auth-form-panel">
    <div className="admin-auth-toolbar">
     <Link href="https://imam-alathri.cc" className="admin-auth-compact-brand" aria-label="الموقع العام"><Brand/></Link>
     <ThemeToggle/>
    </div>
    <div className="admin-auth-heading"><span>لوحة الإدارة</span><h1>{title}</h1></div>
    {children}
    <div className="admin-auth-bottom"><Link href="https://imam-alathri.cc">العودة إلى الموقع العام</Link></div>
   </section>
  </div>
 </main>;
}
