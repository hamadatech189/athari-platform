import {seoOrigin} from '../lib/seo';
import type { Metadata } from 'next';
import type { ReactNode } from 'react';
import { SITE_NAME } from '@athari/shared';
import './globals.css';
import {MotionPage} from './motion';
import {ExperienceProvider} from './experience-client';
export const metadata: Metadata = { metadataBase: seoOrigin()??undefined, title: { default: SITE_NAME, template: '%s | ' + SITE_NAME }, manifest: '/manifest.webmanifest', description: 'منصة لحفظ ونشر التراث العلمي والدعوي', robots: { index: false, follow: false } };
const themeScript = `try { var t=localStorage.getItem('athari-theme'); document.documentElement.dataset.theme=t==='dark' || (!t && matchMedia('(prefers-color-scheme: dark)').matches) ? 'dark':'light'; } catch(e) {}`;
export default function RootLayout({ children }: Readonly<{ children: ReactNode }>) {
  return <html lang="ar" dir="rtl" suppressHydrationWarning><head><script dangerouslySetInnerHTML={{ __html: themeScript }} /></head><body><ExperienceProvider><MotionPage>{children}</MotionPage></ExperienceProvider></body></html>;
}
