import {cache} from 'react';
import {SITE_NAME} from '@athari/shared';
import {archive,asset} from './archive';
export type Identity={name:string;description:string;logo_id:string;hero_id:string;support_phone:string;maintenance:boolean;maintenance_message:string;links:Record<string,string>};
export const defaultIdentity:Identity={name:SITE_NAME,description:'منصة لحفظ التراث العلمي والدعوي وتنظيمه وإتاحته للباحثين وطلاب العلم.',logo_id:'',hero_id:'',support_phone:'01011439841',maintenance:false,maintenance_message:'نعمل على تحسين المنصة، نلقاكم قريبًا بإذن الله.',links:{}};
const text=(v:unknown,fallback:string,max:number)=>typeof v==='string'&&v.trim()?v.trim().slice(0,max):fallback;
export function parseIdentity(value:unknown):Identity{const v=(value&&typeof value==='object'?value:{}) as Record<string,unknown>;const links:Record<string,string>={};for(const [k,link] of Object.entries(v.links&&typeof v.links==='object'?v.links:{})){if(!['youtube','facebook','telegram','website'].includes(k)||typeof link!=='string')continue;try{const u=new URL(link);if(u.protocol==='https:'&&!u.username&&!u.password)links[k]=u.href;}catch{}}
 const phone=text(v.support_phone,defaultIdentity.support_phone,25);
 return {name:text(v.name,defaultIdentity.name,150),description:text(v.description,defaultIdentity.description,500),logo_id:text(v.logo_id,'',36),hero_id:text(v.hero_id,'',36),support_phone:/^\+?[0-9 ()-]{5,25}$/.test(phone)&&phone.replace(/\D/g,'').length>=5?phone:defaultIdentity.support_phone,maintenance:v.maintenance===true,maintenance_message:text(v.maintenance_message,defaultIdentity.maintenance_message,500),links};}
export const identity=cache(async()=>{const r=await archive().from('site_settings').select('value').eq('key','site_identity').eq('is_public',true).maybeSingle();return parseIdentity(r.data?.value);});
export const identityArt=cache(async()=>{const v=await identity();const image=async(id:string)=>{if(!id)return undefined;const a=await asset(id).catch(()=>null);return a?.mime_type.startsWith('image/')?a.url:undefined;};const [logo,hero]=await Promise.all([image(v.logo_id),image(v.hero_id)]);return {...v,logo,hero};});
