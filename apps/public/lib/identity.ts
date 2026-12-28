import {cache} from 'react';
import {SITE_NAME} from '@athari/shared';
import {parseVisualTheme,type VisualTheme} from '@athari/shared/theme';
import {archive,asset} from './archive';
export type Identity={name:string;description:string;logo_id:string;hero_id:string;maintenance:boolean;maintenance_message:string;links:Record<string,string>};
export const defaultIdentity:Identity={name:SITE_NAME,description:'منصة لحفظ التراث العلمي والدعوي وتنظيمه وإتاحته للباحثين وطلاب العلم.',logo_id:'',hero_id:'',maintenance:false,maintenance_message:'نعمل على تحسين المنصة، نلقاكم قريبًا بإذن الله.',links:{}};
const text=(v:unknown,fallback:string,max:number)=>typeof v==='string'&&v.trim()?v.trim().slice(0,max):fallback;
export function parseIdentity(value:unknown):Identity{const v=(value&&typeof value==='object'?value:{}) as Record<string,unknown>;const links:Record<string,string>={};for(const [k,link] of Object.entries(v.links&&typeof v.links==='object'?v.links:{})){if(!['youtube','facebook','telegram','website'].includes(k)||typeof link!=='string')continue;try{const u=new URL(link);if(u.protocol==='https:'&&!u.username&&!u.password)links[k]=u.href;}catch{}}
 return {name:text(v.name,defaultIdentity.name,150),description:text(v.description,defaultIdentity.description,500),logo_id:text(v.logo_id,'',36),hero_id:text(v.hero_id,'',36),maintenance:v.maintenance===true,maintenance_message:text(v.maintenance_message,defaultIdentity.maintenance_message,500),links};}
export const identity=cache(async()=>{const c=await archive();const r=await c.from('site_settings').select('value').eq('key','site_identity').eq('is_public',true).maybeSingle();return parseIdentity(r.data?.value);});
export const identityArt=cache(async()=>{const v=await identity();const image=async(id:string)=>{if(!id)return undefined;const a=await asset(id).catch(()=>null);return a?.mime_type.startsWith('image/')?a.url:undefined;};const [logo,hero]=await Promise.all([image(v.logo_id),image(v.hero_id)]);return {...v,logo,hero};});

export type ScholarProfile={
 name:string;
 title:string;
 short_bio:string;
 biography:string;
 portrait_id:string;
};
export const defaultScholarProfile:ScholarProfile={
 name:'الشيخ إمام بن علي الأثري',
 title:'العالم والداعية',
 short_bio:'',
 biography:'',
 portrait_id:''
};
export function parseScholarProfile(value:unknown):ScholarProfile{
 const v=(value&&typeof value==='object'?value:{}) as Record<string,unknown>;
 const field=(key:string,max:number)=>typeof v[key]==='string'?String(v[key]).trim().slice(0,max):'';
 return {
  name:field('name',150)||defaultScholarProfile.name,
  title:field('title',150),
  short_bio:field('short_bio',600),
  biography:field('biography',12000),
  portrait_id:field('portrait_id',36)
 };
}
export const scholarProfile=cache(async()=>{
 const c=await archive();
 const r=await c.from('site_settings').select('value').eq('key','scholar_profile').eq('is_public',true).maybeSingle();
 return parseScholarProfile(r.data?.value);
});
export const scholarProfileArt=cache(async()=>{
 const profile=await scholarProfile();
 const portrait=profile.portrait_id?await asset(profile.portrait_id).catch(()=>null):null;
 return {...profile,portrait:portrait?.mime_type.startsWith('image/')?portrait.url:undefined};
});


export type PublicVisualTheme=VisualTheme;
export const visualTheme=cache(async()=>{
 const c=await archive();
 const r=await c.from('site_settings').select('value').eq('key','site_visual_theme').eq('is_public',true).maybeSingle();
 return parseVisualTheme(r.data?.value);
});
