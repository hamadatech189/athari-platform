'use server';
import {requireOwner} from '../../../lib/access';
import {redirect} from 'next/navigation';
import {z} from 'zod';
const v=(f:FormData,k:string)=>String(f.get(k)??'').trim();
export async function saveIdentity(f:FormData){const {c}=await requireOwner();const parsed=z.object({name:z.string().min(1).max(150),description:z.string().max(500),logo_id:z.union([z.literal(''),z.string().uuid()]),hero_id:z.union([z.literal(''),z.string().uuid()]),maintenance:z.boolean(),maintenance_message:z.string().max(500)}).safeParse({name:v(f,'name'),description:v(f,'description'),logo_id:v(f,'logo_id'),hero_id:v(f,'hero_id'),maintenance:f.has('maintenance'),maintenance_message:v(f,'maintenance_message')});if(!parsed.success)redirect('/operations?error=fields');const links:Record<string,string>={};for(const k of ['youtube','facebook','telegram','website']){const raw=v(f,k);if(!raw)continue;try{const u=new URL(raw);if(u.protocol!=='https:'||u.username||u.password||raw.length>500)throw Error();links[k]=u.href;}catch{redirect('/operations?error=fields');}}const r=await c.from('site_settings').upsert({key:'site_identity',value:{...parsed.data,links},is_public:true,updated_at:new Date().toISOString()});if(r.error)redirect('/operations?error=database');redirect('/operations?ok=1');}
export async function pruneStats(){const {c}=await requireOwner();const r=await c.rpc('prune_engagement');redirect(r.error?'/operations?error=database':'/operations?ok=1');}


export async function saveVisualTheme(f:FormData){
 const {c}=await requireOwner();
 const color=z.string().regex(/^#[0-9a-fA-F]{6}$/);
 const parsed=z.object({
  primary:color,accent:color,surface:color,background:color,text:color,muted:color,
  font:z.enum(['system','serif']),radius:z.enum(['soft','rounded','sharp']),
  announcement_style:z.enum(['card','bar','minimal'])
 }).safeParse({
  primary:v(f,'primary'),accent:v(f,'accent'),surface:v(f,'surface'),background:v(f,'background'),text:v(f,'text'),muted:v(f,'muted'),
  font:v(f,'font'),radius:v(f,'radius'),announcement_style:v(f,'announcement_style')
 });
 if(!parsed.success)redirect('/operations?error=visual');
 const current=await c.from('site_settings').select('value').eq('key','site_visual_theme').maybeSingle();
 if(current.error)redirect('/operations?error=database');
 const old=current.data?.value&&typeof current.data.value==='object'?current.data.value as Record<string,unknown>:{};
 const r=await c.from('site_settings').upsert({key:'site_visual_theme',value:{...old,...parsed.data},is_public:true,updated_at:new Date().toISOString()});
 if(r.error)redirect('/operations?error=database');
 redirect('/operations?visual_saved=1');
}


export async function saveMemberSettings(f:FormData){
 const {c}=await requireOwner();
 const benefits=['personal_library','learning_progress','course_enrollment','assessments','notifications','certificates'] as const;
 const parsed=z.object({
  enabled:z.boolean(),
  allow_social:z.boolean(),
  welcome_title:z.string().min(3).max(120),
  welcome_message:z.string().max(500),
  benefits:z.array(z.enum(benefits)).max(benefits.length)
 }).safeParse({
  enabled:f.has('enabled'),
  allow_social:f.has('allow_social'),
  welcome_title:v(f,'welcome_title'),
  welcome_message:v(f,'welcome_message'),
  benefits:f.getAll('benefits').map(String)
 });
 if(!parsed.success)redirect('/member-settings?error=fields');
 const current=await c.from('site_settings').select('value').eq('key','registration_settings').maybeSingle();
 if(current.error)redirect('/member-settings?error=database');
 const old=current.data?.value&&typeof current.data.value==='object'?current.data.value as Record<string,unknown>:{};
 const r=await c.from('site_settings').upsert({key:'registration_settings',value:{...old,...parsed.data},is_public:true,updated_at:new Date().toISOString()});
 if(r.error)redirect('/member-settings?error=database');
 redirect('/member-settings?saved=1');
}


export async function saveRewardsSettings(f:FormData){
 const {c}=await requireOwner();
 const parsed=z.object({
  enabled:z.boolean(),
  show_progress:z.boolean(),
  weekly_reading:z.number().int().min(1).max(50),
  weekly_listening:z.number().int().min(1).max(50),
  weekly_library:z.number().int().min(1).max(30),
  welcome_message:z.string().max(300)
 }).safeParse({
  enabled:f.has('enabled'),show_progress:f.has('show_progress'),
  weekly_reading:Number(v(f,'weekly_reading')),weekly_listening:Number(v(f,'weekly_listening')),
  weekly_library:Number(v(f,'weekly_library')),welcome_message:v(f,'welcome_message')
 });
 if(!parsed.success)redirect('/rewards-settings?error=fields');
 const current=await c.from('site_settings').select('value').eq('key','rewards_settings').maybeSingle();
 if(current.error)redirect('/rewards-settings?error=database');
 const old=current.data?.value&&typeof current.data.value==='object'?current.data.value as Record<string,unknown>:{};
 const r=await c.from('site_settings').upsert({key:'rewards_settings',value:{...old,...parsed.data},is_public:true,updated_at:new Date().toISOString()});
 if(r.error)redirect('/rewards-settings?error=database');
 redirect('/rewards-settings?saved=1');
}
