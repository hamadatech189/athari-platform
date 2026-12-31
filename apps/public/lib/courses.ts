import {archive} from './archive';
import {r2Config,signR2} from './r2-sign.mjs';
export type Course={id:string;slug:string;title:string;subtitle:string;summary:string;description:string;objectives:string;instructor:string;category_id:string|null;cover_id:string|null;keywords:string[];status:string;registration_status:string;starts_at:string|null;ends_at:string|null;enrollment_opens_at:string|null;enrollment_closes_at:string|null;capacity:number|null;requirements:string;instructions:string;completion_requirements:string;sequential:boolean;certificate_policy:string;watch_threshold:number;featured:boolean;created_at:string;updated_at:string};
export type CourseStats={section_count:number;lesson_count:number;active_students:number;available_seats:number|null};
export type Outline={section_id:string;section_title:string;section_position:number;lesson_id:string|null;lesson_title:string|null;lesson_position:number|null;kind:string|null;duration_seconds:number|null;available:boolean;completed:boolean;position_seconds:number};
export const courseStatuses:Record<string,string>={draft:'مسودة',upcoming:'قادمة',ongoing:'جارية',completed:'مكتملة',archived:'مؤرشفة'};
export const requestStatuses:Record<string,string>={pending:'قيد المراجعة',accepted:'مقبول',rejected:'مرفوض',cancelled:'ملغي',revoked:'سُحبت الموافقة'};
export function enrollmentOpen(c:Course,stats?:CourseStats|null,now=Date.now()){return ['upcoming','ongoing'].includes(c.status)&&c.registration_status==='open'&&(!c.enrollment_opens_at||Date.parse(c.enrollment_opens_at)<=now)&&(!c.enrollment_closes_at||Date.parse(c.enrollment_closes_at)>now)&&stats?.available_seats!==0;}
export async function courseBySlug(slug:string){const c=await archive();const r=await c.from('courses').select('*').eq('slug',slug).neq('status','draft').maybeSingle();if(r.error)throw new Error('تعذر قراءة الدورة');return r.data as Course|null;}
export async function courseStats(id:string){const c=await archive();const r=await c.rpc('course_catalog_stats',{p_course:id}).maybeSingle();return r.data as CourseStats|null;}
type Media={provider:string;bucket:string;object_path:string;mime_type:string};
export async function temporaryCourseAsset(c:Awaited<ReturnType<typeof archive>>,m:Media,expires=900){
 if(m.provider==='r2'){try{const cfg=r2Config();if(cfg.bucket!==m.bucket)return null;return signR2({...cfg,path:m.object_path,expires});}catch{return null;}}
 if(m.provider==='supabase'){const {data,error}=await c.storage.from(m.bucket).createSignedUrl(m.object_path,expires);return error?null:data?.signedUrl??null;}return null;
}
export async function courseCover(id:string){const c=await archive();const r=await c.rpc('course_cover_asset',{p_course:id}).maybeSingle();return r.data?temporaryCourseAsset(c,r.data as Media,3600):null;}
export async function courseOutline(id:string){const c=await archive();const r=await c.rpc('course_outline',{p_course:id});if(r.error)throw new Error('تعذر قراءة خطة الدورة');return (r.data??[]) as Outline[];}
