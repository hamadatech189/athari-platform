"use client";

import { useSyncExternalStore } from 'react';

export type Locale = 'ar' | 'en';
const EVENT = 'athari-language-change';

function subscribe(onChange: () => void) {
  window.addEventListener(EVENT, onChange);
  return () => window.removeEventListener(EVENT, onChange);
}
function getSnapshot(): Locale {
  return document.documentElement.dataset.lang === 'en' ? 'en' : 'ar';
}
function getServerSnapshot(): Locale { return 'ar'; }

export function useLocale(): Locale {
  return useSyncExternalStore(subscribe, getSnapshot, getServerSnapshot);
}

export function setLocale(locale: Locale) {
  document.documentElement.dataset.lang = locale;
  document.documentElement.lang = locale;
  document.documentElement.dir = locale === 'ar' ? 'rtl' : 'ltr';
  try { localStorage.setItem('athari-language', locale); } catch { /* keep current page language */ }
  window.dispatchEvent(new Event(EVENT));
}

export function LanguageToggle() {
  const locale = useLocale();
  return <button className="language-button" type="button" onClick={() => setLocale(locale === 'ar' ? 'en' : 'ar')} aria-label={locale === 'ar' ? 'Switch to English' : 'التبديل إلى العربية'}>
    <span aria-hidden="true">{locale === 'ar' ? 'EN' : 'عربي'}</span>
  </button>;
}

export function T({ ar, en, className }: { ar: string; en: string; className?: string }) {
  const locale = useLocale();
  return <span className={className}>{locale === 'ar' ? ar : en}</span>;
}

export function DirectionSync() {
  const locale = useLocale();
  return <span hidden data-current-locale={locale} />;
}
