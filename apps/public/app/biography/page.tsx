import {notFound} from 'next/navigation';
import {archive} from '../../lib/archive';
import {identityArt} from '../../lib/identity';
import {publicMetadata} from '../../lib/seo';
import {Header,Footer} from '../site-chrome';

export const metadata=publicMetadata('/biography','السيرة الذاتية');
export const dynamic='force-dynamic';

const fields=[
 ['introduction','التعريف'],['early_life','النشأة والمسيرة العلمية'],['teachers','الشيوخ'],
 ['writings','المؤلفات'],['credentials','الإجازات والشهادات العلمية'],['activities','النشاط العلمي'],
] as const;

export default async function BiographyPage(){
 const [result,branding]=await Promise.all([
  archive().from('site_settings').select('value').eq('key','biography').eq('is_public',true).maybeSingle(),
  identityArt(),
 ]);
 if(result.error)throw new Error('تعذر قراءة السيرة الذاتية');
 const value=result.data?.value;
 const bio=value&&typeof value==='object'?value as Record<string,unknown>:{};
 const sections=fields.flatMap(([key,label])=>typeof bio[key]==='string'&&bio[key].trim()?[{key,label,text:bio[key] as string}]:[]);
 if(!sections.length)notFound();
 return <><Header/><main id="main" className="shell section-block"><article className="panel biography-page">
  <span className="eyebrow">السيرة الذاتية</span><h1>{branding.name}</h1>
  {branding.hero&&<div className="biography-page__image" role="img" aria-label="الصورة المعتمدة للمنصة" style={{backgroundImage:`url(${JSON.stringify(branding.hero)})`}}/>}
  {sections.map(section=><section key={section.key}><h2>{section.label}</h2><p className="biography-page__text">{section.text}</p></section>)}
 </article></main><Footer/></>;
}
