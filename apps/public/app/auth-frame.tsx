import type {ReactNode} from 'react';
import Link from 'next/link';
import {Brand} from '@athari/shared/brand';
import {ThemeToggle} from '@athari/shared/theme-toggle';
import {identityArt} from '../lib/identity';
import './auth.css';

export async function AuthFrame({title,children}:{title:string;children:ReactNode}) {
  const branding=await identityArt();
  const socialNames:Record<string,string>={youtube:'YouTube',facebook:'Facebook',telegram:'Telegram',website:'الموقع المرتبط'};
  return <main className="admin-shell auth-shell">
    <section className="panel admin-panel auth-panel">
      <Link href="/" aria-label="الصفحة الرئيسية">
        {branding.logo
          ? <span className="brand brand--premium"><span className="p11-logo" style={{backgroundImage:`url(${JSON.stringify(branding.logo)})`}} aria-hidden="true"/><span>{branding.name}</span></span>
          : <Brand/>}
      </Link>
      <h1>{title}</h1>{children}
      <div className="auth-links"><Link href="/terms">شروط الاستخدام</Link><Link href="/privacy">سياسة الخصوصية</Link></div>
      <p>الدعم الفني: <a href={`tel:${branding.support_phone.replace(/[^+0-9]/g,'')}`} dir="ltr">{branding.support_phone}</a></p>
      <nav className="auth-social" aria-label="قنوات التواصل">
        {Object.entries(branding.links).map(([key,url])=>socialNames[key]&&url
          ? <a key={key} href={url} target="_blank" rel="noopener noreferrer">{socialNames[key]}</a>
          : null)}
      </nav>
      <div style={{marginTop:20}}><ThemeToggle/></div>
    </section>
    {branding.hero && <aside className="auth-visual" aria-label="صورة المنصة" style={{backgroundImage:`url(${JSON.stringify(branding.hero)})`}}/>}
  </main>;
}
