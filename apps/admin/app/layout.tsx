import localFont from 'next/font/local';
import {headers} from 'next/headers';
import type { Metadata } from 'next';
import type { ReactNode } from 'react';
import { SITE_NAME } from '@athari/shared';
import './globals.css';
import '@athari/shared/heritage-edition.css';
const royalDisplay=localFont({src:'../../../node_modules/@fontsource/noto-naskh-arabic/files/noto-naskh-arabic-arabic-700-normal.woff2',weight:'700',style:'normal',display:'swap',variable:'--royal-display-font',preload:true,adjustFontFallback:false});
export const metadata: Metadata = { title: { default: 'لوحة الإدارة | ' + SITE_NAME, template: '%s | ' + SITE_NAME }, description: 'منصة لحفظ ونشر التراث العلمي والدعوي', robots: { index: false, follow: false } };
const themeScript = `try { var t=localStorage.getItem('athari-theme'); document.documentElement.dataset.theme=t==='dark' || (!t && matchMedia('(prefers-color-scheme: dark)').matches) ? 'dark':'light'; } catch(e) {}`;
export default async function RootLayout({ children }: Readonly<{ children: ReactNode }>) {
  const nonce=(await headers()).get('x-nonce')??undefined;
  return <html className={royalDisplay.variable} lang="ar" dir="rtl" suppressHydrationWarning><head><script nonce={nonce} dangerouslySetInnerHTML={{ __html: themeScript }} /></head><body>{children}</body></html>;
}
