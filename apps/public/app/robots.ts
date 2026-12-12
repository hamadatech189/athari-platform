import type {MetadataRoute} from 'next';
import {indexingEnabled} from '../lib/seo';
import {siteUrl} from '../lib/site-url';
export const dynamic='force-dynamic';
export default function robots():MetadataRoute.Robots{
 if(!indexingEnabled())return {rules:{userAgent:'*',disallow:'/'}};
 return {rules:{userAgent:'*',allow:'/',disallow:['/api/','/auth/']},sitemap:siteUrl('/sitemap.xml').href};
}
