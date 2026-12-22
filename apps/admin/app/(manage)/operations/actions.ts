'use server';
import {requireOwner} from '../../../lib/access';
import {redirect} from 'next/navigation';
import {z} from 'zod';
import {NAVIGATION_LINKS} from '@athari/shared';
const v=(f:FormData,k:string)=>String(f.get(k)??'').trim();
export async function saveIdentity(f:FormData){const {c}=await requireOwner();const parsed=z.object({name:z.string().min(1).max(150),description:z.string().max(500),logo_id:z.union([z.literal(''),z.string().uuid()]),hero_id:z.union([z.literal(''),z.string().uuid()]),support_phone:z.string().regex(/^\+?[0-9 ()-]{5,25}$/).refine(value=>value.replace(/\D/g,'').length>=5),maintenance:z.boolean(),maintenance_message:z.string().max(500)}).safeParse({name:v(f,'name'),description:v(f,'description'),logo_id:v(f,'logo_id'),hero_id:v(f,'hero_id'),support_phone:v(f,'support_phone'),maintenance:f.has('maintenance'),maintenance_message:v(f,'maintenance_message')});if(!parsed.success)redirect('/operations?error=fields');const links:Record<string,string>={};for(const k of ['youtube','facebook','telegram','website']){const raw=v(f,k);if(!raw)continue;try{const u=new URL(raw);if(u.protocol!=='https:'||u.username||u.password||raw.length>500)throw Error();links[k]=u.href;}catch{redirect('/operations?error=fields');}}const r=await c.from('site_settings').upsert({key:'site_identity',value:{...parsed.data,links},is_public:true,updated_at:new Date().toISOString()});if(r.error)redirect('/operations?error=database');redirect('/operations?ok=1');}
export async function pruneStats(){const {c}=await requireOwner();const r=await c.rpc('prune_engagement');redirect(r.error?'/operations?error=database':'/operations?ok=1');}
export async function saveNavigation(form:FormData){
 const {c}=await requireOwner();
 const visible=new Set(form.getAll('visible').map(String));
 const items=NAVIGATION_LINKS.map((link,index)=>{
  const order=v(form,`order:${link.href}`);
  return {link,index,order};
 });
 if(items.some(item=>!/^\d{1,3}$/.test(item.order)))redirect('/operations?error=fields');
 const order=items.sort((a,b)=>Number(a.order)-Number(b.order)||a.index-b.index).map(item=>item.link.href);
 const hidden=NAVIGATION_LINKS.filter(link=>!link.required&&!visible.has(link.href)).map(link=>link.href);
 const result=await c.from('site_settings').upsert({key:'navigation_settings',value:{order,hidden},is_public:true,updated_at:new Date().toISOString()});
 redirect(result.error?'/operations?error=database':'/operations?ok=1');
}
