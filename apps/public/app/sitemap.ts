import type {MetadataRoute} from 'next';
import {archive,sections,sectionOf} from '../lib/archive';
import {indexingEnabled} from '../lib/seo';
import {siteUrl} from '../lib/site-url';
export const dynamic='force-dynamic';
export default async function sitemap():Promise<MetadataRoute.Sitemap>{
 if(!indexingEnabled())return [];
 const c=archive();const entries:MetadataRoute.Sitemap=['/','/about','/live','/privacy','/terms','/copyright','/contact',...Object.keys(sections).map(s=>`/${s}`)].map(path=>({url:siteUrl(path).href}));
 const now=new Date().toISOString();
 const batch=500;
 for(let start=0;;start+=batch){
  const {data,error}=await c.from('content_items').select('id,kind,published_at').eq('status','Published').is('deleted_at',null).or(`published_at.is.null,published_at.lte.${now}`).order('id').range(start,start+batch-1);
  if(error)throw new Error('SITEMAP_CONTENT_FAILED');
  for(const row of data??[]){entries.push({url:siteUrl(`/${sectionOf(row.kind)}/~${row.id}`).href,...(row.published_at?{lastModified:row.published_at}:{})});}
  if(entries.length>49000)throw new Error('SITEMAP_SPLIT_REQUIRED');
  if(!data||data.length<batch)break;
 }
 for(let start=0;;start+=batch){
  const {data,error}=await c.from('scientific_series').select('id,slug').eq('status','Published').is('deleted_at',null).order('id').range(start,start+batch-1);
  if(error)throw new Error('SITEMAP_SERIES_FAILED');
  for(const row of data??[])entries.push({url:siteUrl(`/series/${encodeURIComponent(row.slug)}`).href});
  if(entries.length>49000)throw new Error('SITEMAP_SPLIT_REQUIRED');
  if(!data||data.length<batch)break;
 }
 return entries;
}
