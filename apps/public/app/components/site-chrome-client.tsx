"use client";

import Link from 'next/link';
import { useEffect, useState } from 'react';
import { useSyncExternalStore } from 'react';
import { LanguageToggle, T } from './language-ui';

type HeaderProps = { name: string; logo?: string | null; userName?: string | null; signedIn: boolean };
const links = [
  { href: '/', ar: 'الرئيسية', en: 'Home' },
  { href: '/#sections', ar: 'أقسام التراث', en: 'Library sections' },
  { href: '/fatwas', ar: 'الفتاوى', en: 'Fatwas' },
  { href: '/library', ar: 'مكتبتي', en: 'My library' },
  { href: '/live', ar: 'البث المباشر', en: 'Live stream' },
  { href: '/about', ar: 'عن المنصة', en: 'About' },
];

const THEME_EVENT = 'athari-theme-change';
function useDarkMode() { return useSyncExternalStore((cb) => { window.addEventListener(THEME_EVENT, cb); return () => window.removeEventListener(THEME_EVENT, cb); }, () => document.documentElement.dataset.theme === 'dark', () => false); }
function ThemeButton() { const dark = useDarkMode(); return <button className="theme-button" type="button" aria-pressed={dark} onClick={() => { const next = dark ? 'light' : 'dark'; document.documentElement.dataset.theme = next; try { localStorage.setItem('athari-theme', next); } catch {} window.dispatchEvent(new Event(THEME_EVENT)); }}><T ar={dark ? 'الوضع النهاري' : 'الوضع الليلي'} en={dark ? 'Light mode' : 'Dark mode'}/></button>; }

export function HeaderClient({ name, logo, userName, signedIn }: HeaderProps) {
  const [open, setOpen] = useState(false);
  useEffect(() => {
    if (!open) return;
    const close = (event: KeyboardEvent) => { if (event.key === 'Escape') setOpen(false); };
    window.addEventListener('keydown', close);
    document.body.style.overflow = 'hidden';
    return () => { window.removeEventListener('keydown', close); document.body.style.overflow = ''; };
  }, [open]);
  return <>
    <a className="skip" href="#main"><T ar="انتقل إلى المحتوى" en="Skip to content"/></a>
    <header className="site-header athari-header">
      <div className="shell athari-header-row">
        <button className="menu-trigger" type="button" aria-label="فتح القائمة" aria-expanded={open} onClick={() => setOpen(true)}><span/><span/><span/></button>
        <Link className="athari-brand" href="/" aria-label={name}>
          {logo ? <span className="athari-brand-logo" style={{ backgroundImage: `url(${JSON.stringify(logo)})` }} /> : <span className="athari-brand-mark" aria-hidden="true">أ</span>}
          <span>{name}<small><T ar="المكتبة العلمية الرقمية" en="Digital scholarly library"/></small></span>
        </Link>
        <nav className="desktop-nav" aria-label="التنقل الرئيسي">
          {links.map(item => <Link href={item.href} key={item.href}><T ar={item.ar} en={item.en}/></Link>)}
        </nav>
        <div className="header-tools">
          <Link className="icon-tool" href="/search" aria-label="بحث" title="بحث"><svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="10.8" cy="10.8" r="6.8"/><path d="m16 16 5 5"/></svg></Link>
          <Link className="icon-tool account-tool" href={signedIn ? '/account' : '/login'} aria-label="الحساب" title="الحساب"><svg viewBox="0 0 24 24" aria-hidden="true"><circle cx="12" cy="8" r="3.5"/><path d="M4.5 21a7.5 7.5 0 0 1 15 0"/></svg></Link>
          <LanguageToggle />
          <ThemeButton />
        </div>
      </div>
    </header>
    {open && <div className="drawer-layer" onMouseDown={event => { if (event.target === event.currentTarget) setOpen(false); }}>
      <aside className="site-drawer" aria-label="القائمة الرئيسية" aria-modal="true" role="dialog">
        <div className="drawer-heading"><strong><T ar="تصفح المنصة" en="Explore the platform"/></strong><button type="button" className="drawer-close" onClick={() => setOpen(false)} aria-label="إغلاق القائمة">×</button></div>
        <div className="drawer-profile"><span className="drawer-avatar">{signedIn ? '●' : '◌'}</span><span><b>{signedIn ? (userName || 'حسابي') : <T ar="مرحبًا بك" en="Welcome"/>}</b><small>{signedIn ? <T ar="حساب الطالب" en="Student account"/> : <T ar="استكشف التراث العلمي" en="Explore the scholarly heritage"/>}</small></span></div>
        <nav className="drawer-links">{links.map(item => <Link href={item.href} key={item.href} onClick={() => setOpen(false)}><span><T ar={item.ar} en={item.en}/></span><span aria-hidden="true">↗</span></Link>)}
          <Link href={signedIn ? '/account' : '/login'} onClick={() => setOpen(false)}><span>{signedIn ? <T ar="حسابي" en="My account"/> : <T ar="تسجيل الدخول" en="Sign in"/>}</span><span aria-hidden="true">↗</span></Link>
          <Link href="/contact" onClick={() => setOpen(false)}><span><T ar="تواصل معنا" en="Contact us"/></span><span aria-hidden="true">↗</span></Link>
        </nav>
        <p className="drawer-note"><T ar="منصة لحفظ ونشر التراث العلمي والدعوي." en="A platform preserving and sharing scholarly and educational heritage."/></p>
      </aside>
    </div>}
  </>;
}

export function FooterClient({ name, developer, links: socialLinks }: { name: string; developer: string; links: Record<string, string> }) {
  const socialNames: Record<string, { ar: string; en: string }> = { youtube: { ar: 'يوتيوب', en: 'YouTube' }, facebook: { ar: 'فيسبوك', en: 'Facebook' }, telegram: { ar: 'تيليجرام', en: 'Telegram' }, website: { ar: 'الموقع المرتبط', en: 'Related website' } };
  return <footer className="footer athari-footer"><div className="shell footer-row">
    <span>{name} — <T ar="حقوق المحتوى لأصحابها." en="Content rights belong to their respective owners."/></span>
    <span>{developer}</span>
    <nav aria-label="سياسات المنصة" className="p81-social"><Link href="/privacy"><T ar="الخصوصية" en="Privacy"/></Link><Link href="/terms"><T ar="الشروط" en="Terms"/></Link><Link href="/copyright"><T ar="حقوق المحتوى" en="Copyright"/></Link><Link href="/contact"><T ar="التواصل" en="Contact"/></Link></nav>
    <nav aria-label="روابط التواصل" className="p81-social">{Object.entries(socialLinks).map(([key, url]) => { const label = socialNames[key]; return <a key={key} href={url} target="_blank" rel="noopener noreferrer">{label ? <T ar={label.ar} en={label.en}/> : key}</a>; })}</nav>
  </div></footer>;
}
