import {seoOrigin} from '../lib/seo';
import type { Metadata } from 'next';
import type { ReactNode } from 'react';
import { SITE_NAME } from '@athari/shared';
import {archive} from '../lib/archive';
import './globals.css';
import {MotionPage} from './motion';
import {ExperienceProvider} from './experience-client';
export async function generateMetadata():Promise<Metadata>{
 try{const c=archive();const [identityRow,seoRow]=await Promise.all([c.from('site_settings').select('value').eq('key','site_identity').eq('is_public',true).maybeSingle(),c.from('site_settings').select('value').eq('key','site_seo').eq('is_public',true).maybeSingle()]);const identity=(identityRow.data?.value??{}) as {name?:string};const seo=(seoRow.data?.value??{}) as {title?:string;description?:string;keywords?:string[]};const name=typeof identity.name==='string'&&identity.name.trim()?identity.name.trim():SITE_NAME;const title=typeof seo.title==='string'&&seo.title.trim()?seo.title.trim():name;const description=typeof seo.description==='string'&&seo.description.trim()?seo.description.trim():'منصة لحفظ ونشر التراث العلمي والدعوي';return {metadataBase:seoOrigin()??undefined,title:{default:title,template:'%s | '+name},manifest:'/manifest.webmanifest',description,keywords:Array.isArray(seo.keywords)?seo.keywords:undefined,robots:{index:false,follow:false}};}catch{return {metadataBase:seoOrigin()??undefined,title:{default:SITE_NAME,template:'%s | '+SITE_NAME},manifest:'/manifest.webmanifest',description:'منصة لحفظ ونشر التراث العلمي والدعوي',robots:{index:false,follow:false}};}
}
const themeScript = `try { var t=localStorage.getItem('athari-theme'); document.documentElement.dataset.theme=t==='dark' || (!t && matchMedia('(prefers-color-scheme: dark)').matches) ? 'dark':'light'; } catch(e) {}`;
export default function RootLayout({ children }: Readonly<{ children: ReactNode }>) {
  return <html lang="ar" dir="rtl" suppressHydrationWarning><head><script dangerouslySetInnerHTML={{ __html: themeScript }} /></head><body><ExperienceProvider><MotionPage>{children}</MotionPage></ExperienceProvider></body></html>;
}
