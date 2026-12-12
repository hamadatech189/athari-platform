"use client";
import { useSyncExternalStore } from 'react';
const eventName = 'athari-theme-change';
function subscribe(onChange: () => void) {
  window.addEventListener(eventName, onChange);
  return () => window.removeEventListener(eventName, onChange);
}
function snapshot() { return document.documentElement.dataset.theme === 'dark'; }
function serverSnapshot() { return false; }
export function ThemeToggle() {
  const dark = useSyncExternalStore(subscribe, snapshot, serverSnapshot);
  function toggle() {
    const next = !dark ? 'dark' : 'light';
    document.documentElement.dataset.theme = next;
    try { localStorage.setItem('athari-theme', next); } catch { /* theme remains applied for this page */ }
    window.dispatchEvent(new Event(eventName));
  }
  return <button type="button" className="theme-button" onClick={toggle} aria-pressed={dark}>{dark ? 'الوضع النهاري' : 'الوضع الليلي'}</button>;
}
