'use client';

import Link from 'next/link';
import { useSyncExternalStore, useMemo, useState, useCallback, useRef } from 'react';
import {createPortal} from 'react-dom';
import {useModalFocus} from '@athari/shared/overlay';

type Announcement = {
  id: string;
  title: string;
  body: string | null;
  target_url: string | null;
  background_color: string | null;
  text_color: string | null;
};

const STORAGE_KEY = 'athari-dismissed-announcements-v2';
function subscribeDismissed(onChange: () => void) { window.addEventListener('storage', onChange); return () => window.removeEventListener('storage', onChange); }
function getDismissedSnapshot(): string { try { return localStorage.getItem(STORAGE_KEY) ?? '[]'; } catch { return '[]'; } }
function getServerDismissedSnapshot(): string | undefined { return undefined; }
function readDismissed(raw: string | undefined): string[] { try { const value: unknown = JSON.parse(raw ?? '[]'); return Array.isArray(value) ? value.filter((item): item is string => typeof item === 'string') : []; } catch { return []; } }

export function AnnouncementSpotlight({ announcements, displayStyle = 'card' }: { announcements: Announcement[]; displayStyle?: 'card' | 'bar' | 'minimal' }) {
  const snapshot = useSyncExternalStore(subscribeDismissed, getDismissedSnapshot, getServerDismissedSnapshot);
  const [dismissedOverride, setDismissed] = useState<string[] | null>(null);
  const dismissed = useMemo(() => dismissedOverride ?? readDismissed(snapshot), [dismissedOverride, snapshot]);
  const ready = snapshot !== undefined;

  const current = useMemo(
    () => announcements.find((item) => !dismissed.includes(item.id)),
    [announcements, dismissed],
  );

  const panel=useRef<HTMLElement>(null);
  const close=useCallback(()=> {
    if (!current) return;
    const next = [...new Set([...dismissed, current.id])];
    setDismissed(next);
    try { localStorage.setItem(STORAGE_KEY, JSON.stringify(next)); } catch { /* Storage may be unavailable. */ }
  },[current,dismissed]);
  useModalFocus(Boolean(ready&&current),panel,close);

  if (!ready || !current) return null;
  const rawHref = current.target_url ?? '/';
  const href = (rawHref.startsWith('/') && !rawHref.startsWith('//')) || rawHref.startsWith('https://') ? rawHref : '/';
  const external = href.startsWith('https://');
  const background = /^#[\da-f]{6}$/i.test(current.background_color ?? '') ? current.background_color! : '#102b43';
  const color = /^#[\da-f]{6}$/i.test(current.text_color ?? '') ? current.text_color! : '#fffaf0';

  return createPortal(
    <div className={`ath-announcement-backdrop ath-announcement-${displayStyle==='card'?'mode-card':displayStyle}`} role="presentation" onMouseDown={(event) => { if (event.target === event.currentTarget) close(); }}>
      <section ref={panel} tabIndex={-1} className="ath-announcement-card" role="dialog" aria-modal="true" aria-labelledby="ath-announcement-title" style={{ background, color }}>
        <div className="ath-announcement-ornament" aria-hidden="true">✦</div>
        <button type="button" className="ath-announcement-close" onClick={close} aria-label="إغلاق الإعلان">×</button>
        <span className="ath-announcement-kicker">رسالة من إدارة المنصة</span>
        <h2 id="ath-announcement-title">{current.title}</h2>
        {current.body && <p>{current.body}</p>}
        <div className="ath-announcement-actions">
          {external ? <a href={href} target="_blank" rel="noopener noreferrer" onClick={close} className="ath-announcement-link">معرفة التفاصيل</a> : <Link href={href} onClick={close} className="ath-announcement-link">معرفة التفاصيل</Link>}
          <button type="button" onClick={close} className="ath-announcement-dismiss">لاحقًا</button>
        </div>
        <span className="ath-announcement-footer">تراث الشيخ إمام بن علي الأثري</span>
      </section>
    </div>,document.body
  );
}
