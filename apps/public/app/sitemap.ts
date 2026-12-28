import type {MetadataRoute} from 'next';
import {indexingEnabled} from '../lib/seo';
import {siteUrl} from '../lib/site-url';
import {archive,sectionOf} from '../lib/archive';
export const dynamic='force-dynamic';
export default async function sitemap():Promise<MetadataRoute.Sitemap>{
 if(!indexingEnabled())return [];
 const pages:MetadataRoute.Sitemap=['/','/about','/live','/privacy','/terms','/copyright','/contact','/books','/courses','/lessons','/transcripts','/audio','/video','/series','/clips','/fatwas'].map(path=>({url:siteUrl(path).href}));
 const c=await archive();
 for(let start=0;start<24000;start+=500){
  const {data,error}=await c.from('content_items').select('id,kind,slug,published_at').eq('status','Published').is('deleted_at',null).or('published_at.is.null,published_at.lte.now').order('id').range(start,start+499);
  if(error)throw new Error('تعذر قراءة خريطة المواد المنشورة');
  for(const row of data??[])if(row.slug&&['book','audio','video','transcript','article','clip','fatwa'].includes(row.kind))pages.push({url:siteUrl('/'+sectionOf(row.kind)+'/'+encodeURIComponent(row.slug)).href,...(row.published_at?{lastModified:new Date(row.published_at)}:{})});
  if(!data||data.length<500)break;
 }
 for(let start=0;start<24000;start+=500){
  const {data,error}=await c.from('scientific_series').select('id,slug').eq('status','Published').is('deleted_at',null).order('id').range(start,start+499);
  if(error)throw new Error('تعذر قراءة خريطة السلاسل المنشورة');
  for(const row of data??[])if(row.slug)pages.push({url:siteUrl('/series/'+encodeURIComponent(row.slug)).href});
  if(!data||data.length<500)break;
 }
 const {data:courses,error:coursesError}=await c.from('courses').select('slug,updated_at').neq('status','draft').order('id').limit(1000);if(coursesError)throw new Error('تعذر قراءة خريطة الدورات');for(const row of courses??[])pages.push({url:siteUrl('/courses/'+encodeURIComponent(row.slug)).href,lastModified:new Date(row.updated_at)});
 return pages;
}
