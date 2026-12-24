'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { ThemeToggle } from '@athari/shared/theme-toggle';

type DrawerProps = {
  brandName: string;
  isSignedIn: boolean;
  displayName: string;
};

const GROUPS = [
  {
    id: 'heritage',
    title: 'أقسام التراث العلمي',
    links: [
      { href: '/#sections', label: 'جميع أقسام التراث' },
      { href: '/books', label: 'المكتبة العلمية والكتب' },
      { href: '/audio', label: 'الدروس الصوتية' },
      { href: '/video', label: 'الدروس المرئية' },
      { href: '/series', label: 'السلاسل العلمية' },
      { href: '/transcripts', label: 'التفريغات العلمية' },
      { href: '/fatwas', label: 'الفتاوى والاستشارات' },
      { href: '/ask-fatwa', label: 'إرسال سؤال شرعي' },
    ],
  },
  {
    id: 'learning',
    title: 'التعلم والمتابعة',
    links: [
      { href: '/library', label: 'مكتبتي والمفضلة' },
      { href: '/live', label: 'البث المباشر وجدول البرامج' },
      { href: '/search', label: 'البحث العلمي الشامل' },
      { href: '/account', label: 'حساب الطالب والملف العلمي' },
      { href: '/tasbeeh', label: 'المسبحة الإلكترونية' },
    ],
  },
  {
    id: 'about',
    title: 'عن المنصة والتواصل',
    links: [
      { href: '/about', label: 'التعريف بالمنصة والسيرة' },
      { href: '/contact', label: 'التواصل والدعم الفني' },
      { href: '/privacy', label: 'سياسة الخصوصية' },
      { href: '/terms', label: 'شروط الاستخدام' },
      { href: '/copyright', label: 'حقوق المحتوى' },
    ],
  },
];

export function SiteDrawer({ brandName, isSignedIn, displayName }: DrawerProps) {
  const [open, setOpen] = useState(false);
  const [expanded, setExpanded] = useState<Record<string, boolean>>({
    heritage: true,
    learning: true,
    about: false,
  });

  useEffect(() => {
    if (!open) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setOpen(false);
    };
    window.addEventListener('keydown', onKeyDown);

    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [open]);

  function toggleGroup(id: string) {
    setExpanded((prev) => ({ ...prev, [id]: !prev[id] }));
  }

  return (
    <>
      <button
        type="button"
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

      {open && (
        <div
          className="ath-drawer-backdrop"
          role="presentation"
          onClick={() => setOpen(false)}
        />
      )}

      <aside
        id="ath-site-drawer"
        className={`ath-drawer${open ? ' is-open' : ''}`}
        aria-label="القائمة الرئيسية للمنصة"
        aria-hidden={!open}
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
          <Link href="/" className="ath-drawer-home" onClick={() => setOpen(false)}>
            <span>الصفحة الرئيسية</span>
            <span aria-hidden="true">←</span>
          </Link>

          {GROUPS.map((group) => {
            const isOpen = !!expanded[group.id];
            return (
              <div key={group.id} className="ath-drawer-group">
                <button
                  type="button"
                  className="ath-drawer-group-btn"
                  aria-expanded={isOpen}
                  onClick={() => toggleGroup(group.id)}
                >
                  <span>{group.title}</span>
                  <span className={`ath-chevron${isOpen ? ' is-open' : ''}`} aria-hidden="true">⌄</span>
                </button>
                {isOpen && (
                  <ul className="ath-drawer-links">
                    {group.links.map((item) => (
                      <li key={item.href}>
                        <Link href={item.href} onClick={() => setOpen(false)}>
                          {item.label}
                        </Link>
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            );
          })}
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
      </aside>
    </>
  );
}
