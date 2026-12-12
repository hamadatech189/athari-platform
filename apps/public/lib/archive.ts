import {createClient} from '@supabase/supabase-js';
import {r2Read} from './r2-sign.mjs';
// Always use an anonymous client for the public archive, even for signed-in administrators.
export function archive(){return createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!,process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY!,{auth:{persistSession:false,autoRefreshToken:false,detectSessionInUrl:false},global:{fetch:(input,init)=>fetch(input,{...init,cache:'no-store'})}});}
export const sections={audio:{title:'الدروس الصوتية',kind:'audio'},video:{title:'الدروس المرئية',kind:'video'},books:{title:'الكتب والتفريغات',kind:'library'},transcripts:{title:'التفريغات النصية',kind:'transcript'},series:{title:'السلاسل العلمية',kind:'series'},clips:{title:'المقاطع الدعوية',kind:'clip'},fatwas:{title:'الفتاوى الشرعية',kind:'fatwa'}} as const;
export type Section=keyof typeof sections;
export type Entry={id:string;kind:string;title:string;slug:string;summary:string;published_at:string|null;score?:number};
export function sectionOf(kind:string):string{return ({book:'books',transcript:'transcripts',clip:'clips',fatwa:'fatwas'} as Record<string,string>)[kind]??kind;}
export function href(e:Entry){return `/${sectionOf(e.kind)}/${encodeURIComponent(e.slug)}`;}
export function validSection(s:string):s is Section{return Object.hasOwn(sections,s);}
export type Query={q?:string;category?:string;sort?:string;page?:string};
export async function list(section:string|null,query:Query={},size=12){const page=Math.max(1,Math.min(1000,Number.parseInt(query.page??'1',10)||1));const q=typeof query.q==='string'?query.q.slice(0,200):'';const category=typeof query.category==='string'&&/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(query.category)?query.category:null;const c=archive();const {data,error}=section==='fatwa'?await c.rpc('fatwa_search',{p_q:q,p_category:category,p_newest:query.sort==='newest'||!q,p_offset:(page-1)*size,p_size:size+1}):await c.rpc('archive_search',{q,section,category,newest:query.sort!=='relevance',page_offset:(page-1)*size,page_size:size+1});if(error)throw new Error('تعذر قراءة الأرشيف');const rows=(data??[]) as Entry[];return {rows:rows.slice(0,size),more:rows.length>size,page};}
type AssetRow={provider:string;bucket:string;object_path:string;mime_type:string;duration_seconds:number|null;size_bytes:number|null};
type PlaybackRow={object_path:string;poster_path:string|null;mime_type:string;duration_seconds:number;size_bytes:number};
export async function asset(id:string|null){
 if(!id)return null;
 const c=archive();
 const {data,error}=await c.rpc('archive_asset',{asset:id}).maybeSingle();
 if(error)throw new Error('تعذر قراءة بيانات الوسائط');
 const a=data as AssetRow|null;
 if(!a)return null;
 if(a.provider==='youtube'){
  if(!/^[A-Za-z0-9_-]{11}$/.test(a.object_path))return null;
  const url=`https://www.youtube.com/watch?v=${a.object_path}`;
  return {...a,url,originalUrl:url,posterUrl:undefined as string|undefined,optimized:false};
 }
 if(a.provider==='r2'){const url=r2Read(a.bucket,a.object_path);return url?{...a,url,originalUrl:url,posterUrl:undefined as string|undefined,optimized:false}:null;}
 if(a.provider!=='supabase')return null;
 const original=await c.storage.from(a.bucket).createSignedUrl(a.object_path,3600);
 if(original.error)return null;
 const fallback={...a,url:original.data.signedUrl,originalUrl:original.data.signedUrl,posterUrl:undefined as string|undefined,optimized:false};
 if(!/^(audio|video)\//.test(a.mime_type))return fallback;
 const variant=await c.rpc('archive_playback',{p_asset:id}).maybeSingle();
 if(variant.error){console.error('ARCHIVE_PLAYBACK_ERROR',variant.error.code);return fallback;}
 const v=variant.data as PlaybackRow|null;
 if(!v)return fallback;
 const bucket=c.storage.from('athari-playback');
 const [play,poster]=await Promise.all([bucket.createSignedUrl(v.object_path,3600),v.poster_path?bucket.createSignedUrl(v.poster_path,3600):Promise.resolve(null)]);
 if(play.error)return fallback;
 return {...fallback,...v,bucket:'athari-playback',url:play.data.signedUrl,posterUrl:poster?.data?.signedUrl,optimized:true};
}
