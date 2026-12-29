import type { ReactNode } from 'react';
import Link from 'next/link';
import { Brand } from '@athari/shared/brand';
import { ThemeToggle } from '@athari/shared/theme-toggle';
import './auth.css';

export function AuthFrame({title,subtitle,children}:{title:string;subtitle?:string;children:ReactNode}){
 return <main className="auth-stage auth-compact-stage" id="main">
  <div className="auth-card auth-compact-card">
   <section className="auth-panel-body">
    <div className="auth-panel-head">
     <Link href="/" className="auth-compact-brand" aria-label="الصفحة الرئيسية"><Brand/></Link>
     <ThemeToggle/>
    </div>
    <div className="auth-heading"><h1>{title}</h1>{subtitle&&<p className="auth-subtitle">{subtitle}</p>}</div>
    {children}
    <footer className="auth-panel-foot">
     <Link href="/">العودة للموقع</Link>
     <nav aria-label="روابط المساعدة" className="auth-legal-links">
      <Link href="/privacy">الخصوصية</Link><Link href="/terms">الشروط</Link><Link href="/contact">الدعم الفني</Link>
     </nav>
    </footer>
   </section>
  </div>
 </main>;
}
