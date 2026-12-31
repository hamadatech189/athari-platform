'use client';

import { useCallback, useRef, useState } from 'react';
import {createPortal} from 'react-dom';
import {usePathname} from 'next/navigation';
import {useModalFocus} from '@athari/shared/overlay';
import Link from 'next/link';
import { ThemeToggle } from '@athari/shared/theme-toggle';
import {PUBLIC_MAIN_LINKS} from '../lib/navigation';
import {UserRound,BookOpen,Headphones,Clapperboard,MessageCircleQuestion,ChevronLeft,GraduationCap,ClipboardCheck} from 'lucide-react';
const drawerIcons={'/about':UserRound,'/books':BookOpen,'/lessons':Headphones,'/clips':Clapperboard,'/fatwas':MessageCircleQuestion,'/courses':GraduationCap,'/exams':ClipboardCheck};

type DrawerProps = {
  brandName: string;
  isSignedIn: boolean;
  displayName: string;
};

export function SiteDrawer({ brandName, isSignedIn, displayName }: DrawerProps) {
  const [open, setOpen] = useState(false);
  const drawerRef=useRef<HTMLElement>(null);
  const triggerRef=useRef<HTMLButtonElement>(null);
  const pathname=usePathname();
  const [lastPath,setLastPath]=useState(pathname);
  if(lastPath!==pathname){setLastPath(pathname);if(open)setOpen(false);}
  const close=useCallback(()=>setOpen(false),[]);
  useModalFocus(open,drawerRef,close,triggerRef);

  return (
    <>
      <button
        type="button"
        ref={triggerRef}
        className="ath-icon-btn ath-menu-btn"
        aria-label="فتح القائمة الجانبية"
        aria-expanded={open}
        aria-controls="ath-site-drawer"
        onClick={() => setOpen(true)}
      >
        <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true">
          <path d="M4 6h16M4 12h16M4 18h16" />
        </svg>
      </button>

      {open && createPortal(<><div
          className="ath-drawer-backdrop"
          role="presentation"
          onClick={() => setOpen(false)}
        />

      <aside
        ref={drawerRef}
        role="dialog"
        aria-modal={open||undefined}
        id="ath-site-drawer"
        className="ath-drawer is-open"
        aria-label="القائمة الرئيسية للمنصة"
        tabIndex={-1}
      >
        <div className="ath-drawer-head">
          <div className="ath-drawer-title">
            <span className="ath-drawer-dot" aria-hidden="true" />
            <strong>{brandName}</strong>
          </div>
          <button
            type="button"
            className="ath-icon-btn"
            aria-label="إغلاق القائمة"
            onClick={() => setOpen(false)}
          >
            <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true">
              <path d="M18 6 6 18M6 6l12 12" />
            </svg>
          </button>
        </div>

        <nav className="ath-drawer-body" aria-label="أقسام المنصة">
          <div className="ath-drawer-primary">{PUBLIC_MAIN_LINKS.map(item=>{const Icon=drawerIcons[item.href];return <Link href={item.href} key={item.href} onClick={close}><span className="royal-drawer-link"><Icon size={21} strokeWidth={1.7} aria-hidden="true"/>{item.label}</span><ChevronLeft size={18} aria-hidden="true"/></Link>})}</div>
        </nav>

        <div className="ath-drawer-foot">
          <Link
            href={isSignedIn ? '/account' : '/login'}
            className="ath-drawer-account"
            onClick={() => setOpen(false)}
          >
            {isSignedIn ? `مرحبًا${displayName ? `، ${displayName}` : ' — حسابي'}` : 'تسجيل الدخول / إنشاء حساب'}
          </Link>
          <div className="ath-drawer-theme">
            <ThemeToggle />
          </div>
        </div>
      </aside></>,document.body)}
    </>
  );
}
