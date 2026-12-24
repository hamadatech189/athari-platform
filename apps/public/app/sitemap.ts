import type {MetadataRoute} from 'next';
import {indexingEnabled} from '../lib/seo';
import {siteUrl} from '../lib/site-url';
export const dynamic='force-dynamic';
export default async function sitemap():Promise<MetadataRoute.Sitemap>{
 if(!indexingEnabled())return [];
 return ['/','/about','/live','/privacy','/terms','/copyright','/contact','/books','/transcripts','/audio','/video','/series','/clips','/fatwas','/courses','/assessments'].map(path=>({url:siteUrl(path).href}));
}
