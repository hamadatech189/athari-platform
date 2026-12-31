import {headers} from 'next/headers';
import {seoOrigin,indexingEnabled} from '../lib/seo';
import type { Metadata } from 'next';
import type { ReactNode, CSSProperties } from 'react';
import { SITE_NAME } from '@athari/shared';
import './globals.css';
import '@athari/shared/heritage-edition.css';
import './heritage-v3.css';
import {MotionPage} from './motion';
import {ExperienceProvider} from './experience-client';
import {visualTheme} from '../lib/identity';
import {lightThemeStyles} from '@athari/shared/theme';
export const metadata: Metadata = { metadataBase: seoOrigin()??undefined, title: { default: SITE_NAME, template: '%s | ' + SITE_NAME }, manifest: '/manifest.webmanifest', icons:{icon:'/api/site-icon'}, description: 'منصة لحفظ ونشر التراث العلمي والدعوي', robots: { index: indexingEnabled(), follow: indexingEnabled() } };
const themeScript = `try { var t=localStorage.getItem('athari-theme'); document.documentElement.dataset.theme=t==='dark' || (!t && matchMedia('(prefers-color-scheme: dark)').matches) ? 'dark':'light'; var l=localStorage.getItem('athari-language'); document.documentElement.dataset.lang=l==='en'?'en':'ar'; document.documentElement.lang=l==='en'?'en':'ar'; document.documentElement.dir=l==='en'?'ltr':'rtl'; } catch(e) {}`;
export default async function RootLayout({ children }: Readonly<{ children: ReactNode }>) {
  const theme=await visualTheme();
  const style=lightThemeStyles(theme) as CSSProperties;
  const nonce=(await headers()).get('x-nonce')??undefined;
  return <html lang="ar" dir="rtl" data-lang="ar" data-font={theme.font} data-radius={theme.radius} data-announcement-style={theme.announcement_style} suppressHydrationWarning style={style}><head><script nonce={nonce} dangerouslySetInnerHTML={{ __html: themeScript }} /></head><body><ExperienceProvider><MotionPage>{children}</MotionPage></ExperienceProvider></body></html>;
}
