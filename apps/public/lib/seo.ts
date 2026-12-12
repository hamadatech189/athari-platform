import type {Metadata} from 'next';
import {SITE_NAME} from '@athari/shared';
import {siteUrl} from './site-url';
export function seoOrigin(): URL|null {try{return siteUrl('/');}catch{return null;}}
export function indexingEnabled(){const origin=seoOrigin();return process.env.SEO_INDEXING==='true'&&!!origin&&origin.protocol==='https:'&&!['localhost','127.0.0.1','[::1]'].includes(origin.hostname)&&(!process.env.VERCEL_ENV||process.env.VERCEL_ENV==='production');}
export const noIndex:Metadata={robots:{index:false,follow:false}};
export function cleanDescription(value:string|null|undefined){return (value??'').replace(/<[^>]*>/g,' ').replace(/\s+/g,' ').trim().slice(0,220)||'منصة لحفظ ونشر التراث العلمي والدعوي للشيخ إمام بن علي الأثري.';}
export function publicMetadata(path:string,title:string,description?:string|null,image?:string):Metadata{
 const origin=seoOrigin(),desc=cleanDescription(description),index=indexingEnabled();
 const url=origin?siteUrl(path):undefined;
 const images=origin?[image??siteUrl('/athari-512.png').href]:undefined;
 return {title,description:desc,robots:{index,follow:index},...(url?{alternates:{canonical:url}}:{}),openGraph:{title,description:desc,siteName:SITE_NAME,locale:'ar_EG',type:'website',url,images},twitter:{card:'summary_large_image',title,description:desc,images}};
}
