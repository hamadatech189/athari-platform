'use server';
import {requireAdmin,requireOwner,requirePermission,can} from '../../lib/access';
import {supabase} from '../../lib/supabase';
import {isKind} from '../../lib/manage';
import {redirect} from 'next/navigation';
import {z} from 'zod';
import {randomUUID,randomBytes,createHash} from 'node:crypto';
const uuid=z.string().uuid();
function youtubeId(raw:string):string|null {
  try {
    const u=new URL(raw);
    if(u.protocol!=='https:'||u.username||u.password||u.port)return null;
    const parts=u.pathname.split('/').filter(Boolean);
    let id:string|null=null;
    if(u.hostname==='youtu.be'&&parts.length===1)id=parts[0];
    else if(['youtube.com','www.youtube.com','m.youtube.com'].includes(u.hostname)){
      if(u.pathname==='/watch')id=u.searchParams.get('v');
      else if(parts.length===2&&['shorts','embed','live'].includes(parts[0]))id=parts[1];
    }
    return id&&/^[A-Za-z0-9_-]{11}$/.test(id)?id:null;
  } catch {return null;}
}
const val=(f:FormData,k:string)=>String(f.get(k)??'').trim();
const opt=(f:FormData,k:string)=>val(f,k)||null;
function fail(path:string,message:string){
 const reason=message.includes('Episode has linked content')?'linked':message.includes('Confirmation required')?'confirm':message.includes('Invalid YouTube')?'youtube':message.includes('Missing source')?'fatwa':message.includes('Missing body')?'body':message.includes('Invalid transcript timestamp')?'segments':message.includes('Invalid fields')?'fields':message.includes('Content details required')?'file':message.includes('Media not ready')||message.includes('Invalid media')?'media':message.includes('duplicate key')?'duplicate':message.includes('Access denied')||message.includes('row-level security')?'permission':message.includes('schema cache')?'migration':'database';
 console.error('ADMIN_WRITE',reason);
 redirect(path+(path.includes('?')?'&':'?')+'error='+reason);
}
function parseTimedSegments(raw:string):{start_seconds:number;text:string}[]|null{
 const lines=raw.split(/\r?\n/).map(line=>line.trim()).filter(Boolean);
 if(lines.length>5000)return null;
 const output:{start_seconds:number;text:string}[]=[];
 let previous=-1;
 for(const line of lines){
  const split=line.indexOf('|');
  if(split<1)return null;
  const stamp=line.slice(0,split).trim();
  const text=line.slice(split+1).trim();
  const parts=stamp.split(':');
  if(!text||text.length>10000||(parts.length!==2&&parts.length!==3)||parts.some(x=>!/^\d{1,4}$/.test(x)))return null;
  const numbers=parts.map(Number);
  let seconds:number;
  if(parts.length===2){if(numbers[1]>59)return null;seconds=numbers[0]*60+numbers[1];}
  else{if(numbers[1]>59||numbers[2]>59)return null;seconds=numbers[0]*3600+numbers[1]*60+numbers[2];}
  if(seconds<previous)return null;
  previous=seconds;
  output.push({start_seconds:seconds,text});
 }
 return output;
}

export async function saveContent(f:FormData){
 const identity=await requireAdmin();
 const {c}=identity;
 const k=val(f,'kind'),id=val(f,'id');
 const path=id&&uuid.safeParse(id).success?`/content/${id}`:`/content/new?kind=${encodeURIComponent(k)}`;
 if(!isKind(k)||(id&&!uuid.safeParse(id).success))return fail('/content','Invalid identity');
 if(!can(identity,`content.manage.${k}`))return fail(path,'Access denied');
 if(val(f,'intent')==='publish'&&!can(identity,'content.publish'))return fail(path,'Publish permission required');
 const v=z.object({title:z.string().min(1).max(500),slug:z.string().min(1).max(250).regex(/^[\p{L}\p{N}_-]+$/u),summary:z.string().max(5000),description:z.string().max(100000),speaker:z.string().min(1).max(200),category_id:uuid.nullable(),cover_id:uuid.nullable(),allow_download:z.boolean()}).safeParse({title:val(f,'title'),slug:val(f,'slug')||`${val(f,'title').normalize('NFKC').replace(/[^\p{L}\p{N}]+/gu,'-').replace(/^-+|-+$/g,'').slice(0,170)||'material'}-${randomUUID().slice(0,8)}`,summary:val(f,'summary'),description:val(f,'description'),speaker:val(f,'speaker'),category_id:opt(f,'category_id'),cover_id:opt(f,'cover_id'),allow_download:f.has('allow_download')});
 if(!v.success)return fail(path,'Invalid fields');
 const detail:Record<string,string|null>={};
 for(const field of ['asset_id','recorded_on','quality','author','editor','publisher','page_count','issued_on','body','related_content_id','question','answer','source','reference','attachment_id','reading_minutes'])detail[field]=opt(f,field);
 if(Object.values(detail).some(x=>x&&x.length>500000))return fail(path,'Too long');
 if(k==='book'&&!detail.author)detail.author=v.data.speaker;
 if(k==='fatwa'&&(!detail.question||!detail.answer||!detail.source))return fail(path,'Missing source');
 if(k==='article'&&(!detail.body||!detail.source))return fail(path,'Missing source or body');
 if(k==='article'&&!detail.author)detail.author=v.data.speaker;
 if(k==='transcript'&&!detail.body)return fail(path,'Missing body');
 const link=val(f,'youtube_url');
 if(link){
  const yid=youtubeId(link);
  if(!yid||!['video','clip','fatwa'].includes(k))return fail(path,'Invalid YouTube URL');
  const registered=await c.rpc('register_youtube_asset',{p_video_id:yid});
  if(registered.error||typeof registered.data!=='string')return fail(path,registered.error?.message??'Invalid YouTube asset');
  if(k==='fatwa')detail.attachment_id=registered.data;else detail.asset_id=registered.data;
 }
 const tags=f.getAll('tags').map(String);
 if(tags.some(t=>!uuid.safeParse(t).success))return fail(path,'Invalid tag');
 const {data,error}=await c.rpc('admin_save_content',{p_id:id||null,p_kind:k,p_data:v.data,p_detail:detail,p_publish:val(f,'intent')==='publish',p_tags:tags});
 if(error)return fail(path,error.message);
 const contentId=String(data);
 if(k==='book'){
  const relatedIds=f.getAll('related_content_ids').map(String);
  if(relatedIds.length>30||relatedIds.some(x=>!uuid.safeParse(x).success))return fail(`/content/${contentId}`,'Invalid related material');
  const order=val(f,'display_order');
  const displayOrder=order?Number(order):0;
  if(!Number.isSafeInteger(displayOrder))return fail(`/content/${contentId}`,'Invalid display order');
  const extra=await c.rpc('admin_save_book_metadata',{p_content_id:contentId,p_source:val(f,'source'),p_rights_note:val(f,'rights_note'),p_searchable_text:val(f,'searchable_text'),p_display_order:displayOrder,p_related_ids:relatedIds});
  if(extra.error)return fail(`/content/${contentId}`,extra.error.message);
 }
 if(k==='transcript'){
  const segments=parseTimedSegments(val(f,'timed_segments_text'));
  if(!segments)return fail(`/content/${contentId}`,'Invalid transcript timestamp');
  const extra=await c.rpc('admin_save_transcript_extras',{p_content_id:contentId,p_pdf_asset_id:opt(f,'pdf_asset_id'),p_audio_asset_id:opt(f,'audio_asset_id'),p_related_series_id:opt(f,'related_series_id'),p_related_episode_id:opt(f,'related_episode_id'),p_timed_segments:segments});
  if(extra.error)return fail(`/content/${contentId}`,extra.error.message);
 }
 redirect(`/content/${contentId}?ok=1`);
}

export async function contentStatus(f:FormData){const identity=await requireAdmin();const {c,role}=identity;const id=uuid.parse(val(f,'id')),intent=val(f,'intent');if(!['Draft','Pending','Archived','Published','trash','restore'].includes(intent))return fail('/content','Invalid status');const existing=await c.from('content_items').select('kind').eq('id',id).maybeSingle();if(existing.error||!existing.data)return fail('/content','Access denied');const kind=String(existing.data.kind);if(['trash','restore'].includes(intent)){if(role!=='OWNER'||val(f,'confirm')!=='نعم')return fail('/content','Owner confirmation required');const patch=intent==='trash'?{status:'Archived',deleted_at:new Date().toISOString()}:{status:'Draft',deleted_at:null};const {error}=await c.from('content_items').update(patch).eq('id',id).select('id').single();if(error)return fail('/content',error.message);redirect('/content?ok=1');}if(intent==='Published'&&!can(identity,'content.publish'))return fail('/content','Publish permission required');if(intent==='Pending'&&!can(identity,'content.review'))return fail('/content','Review permission required');if(intent==='Archived'&&!can(identity,'content.archive'))return fail('/content','Archive permission required');if(intent==='Draft'&&!can(identity,`content.manage.${kind}`))return fail('/content','Access denied');if(['Published','Archived'].includes(intent)&&!can(identity,`content.manage.${kind}`)&&!can(identity,'content.review'))return fail('/content','Access denied');const {error}=await c.rpc('admin_set_content_status',{p_id:id,p_status:intent});if(error)return fail('/content',error.message);redirect('/content?ok=1');}

export async function taxonomy(f:FormData){
 const {c}=await requirePermission('taxonomy.manage');
 const t=val(f,'table');
 if(t!=='categories'&&t!=='tags')return fail('/categories','Invalid table');
 const name=z.string().min(1).max(150).parse(val(f,'name'));
 const id=val(f,'id');
 if(t==='categories'){
  const slug=z.string().min(1).max(150).regex(/^[\p{L}\p{N}_-]+$/u).parse(val(f,'slug')||`${name.replace(/[^\p{L}\p{N}]+/gu,'-').slice(0,100)||'category'}-${randomUUID().slice(0,8)}`);
  const parentId=opt(f,'parent_id');
  if(parentId&&!uuid.safeParse(parentId).success)return fail('/categories','Invalid parent category');
  if(id&&parentId===id)return fail('/categories','Category cannot be its own parent');
  const payload={name,slug,parent_id:parentId,cover_id:uuid.nullable().parse(opt(f,'cover_id'))};
  const r=id?await c.from('categories').update(payload).eq('id',uuid.parse(id)).select('id').single():await c.from('categories').insert(payload);
  if(r.error)return fail('/categories',r.error.message);
  redirect('/categories?ok=1');
 }
 const payload={name};
 const r=id?await c.from('tags').update(payload).eq('id',uuid.parse(id)).select('id').single():await c.from('tags').insert(payload);
 if(r.error)return fail('/tags',r.error.message);
 redirect('/tags?ok=1');
}

export async function publisher(f:FormData){const {c}=await requireOwner();const email=z.string().email().parse(val(f,'email'));if(val(f,'confirm')!=='نعم')return fail('/administrators','Confirmation required');const {error}=await c.rpc('admin_publisher',{p_email:email,p_active:val(f,'active')==='true'});if(error)return fail('/administrators',error.message);redirect('/administrators?ok=1');}
export async function homepage(f:FormData){const {c}=await requirePermission('settings.manage');const keys=val(f,'sections').split(',').map(s=>s.trim()).filter(Boolean);const allowed=['audio','video','books','transcripts','series','clips','fatwas'];if(keys.some(k=>!allowed.includes(k))||new Set(keys).size!==keys.length)return fail('/settings','Invalid sections');const {error}=await c.from('site_settings').upsert({key:'homepage_sections',value:keys,is_public:true,updated_at:new Date().toISOString()});if(error)return fail('/settings',error.message);redirect('/settings?ok=1');}
export async function series(f:FormData){const {c,user,role}=await requirePermission('series.manage');const id=val(f,'id');const payload={title:z.string().min(1).max(500).parse(val(f,'title')),slug:z.string().min(1).max(250).regex(/^[\p{L}\p{N}_-]+$/u).parse(val(f,'slug')||`${val(f,'title').replace(/[^\p{L}\p{N}]+/gu,'-').slice(0,150)||'series'}-${randomUUID().slice(0,8)}`),cover_id:uuid.nullable().parse(opt(f,'cover_id')),description:val(f,'description'),speaker:val(f,'speaker'),display_order:z.coerce.number().int().parse(val(f,'display_order')),category_id:opt(f,'category_id'),starts_on:opt(f,'starts_on'),ends_on:opt(f,'ends_on')};let r;if(id){let q=c.from('scientific_series').update({...payload,status:val(f,'status')==='Published'?'Published':'Draft'}).eq('id',uuid.parse(id)).is('deleted_at',null);if(role==='PUBLISHER')q=q.eq('created_by',user.id);r=await q.select('id').single();}else{r=await c.from('scientific_series').insert(payload);}if(r.error)return fail('/series',r.error.message);redirect('/series?ok=1');}
export async function episode(f:FormData){const {c}=await requirePermission('series.manage');const {error}=await c.from('series_episodes').insert({series_id:uuid.parse(val(f,'series_id')),position:z.coerce.number().int().positive().parse(val(f,'position')),title:z.string().min(1).max(500).parse(val(f,'title'))});if(error)return fail('/series',error.message);redirect('/series?ok=1');}
export async function linkEpisode(f:FormData){const {c}=await requirePermission('series.manage');const payload={episode_id:uuid.parse(val(f,'episode_id')),content_id:uuid.parse(val(f,'content_id'))};const {error}=await c.from('episode_content').insert(payload);if(error)return fail('/series',error.message);redirect('/series?ok=1');}


export async function updateEpisode(f:FormData){
 const {c}=await requirePermission('series.manage');
 const id=uuid.parse(val(f,'episode_id'));
 const title=z.string().min(1).max(500).parse(val(f,'title'));
 const position=z.coerce.number().int().positive().max(100000).parse(val(f,'position'));
 const {error}=await c.from('series_episodes').update({title,position}).eq('id',id).select('id').single();
 if(error)return fail('/series',error.message);
 redirect('/series?ok=1');
}

export async function unlinkEpisodeContent(f:FormData){
 const {c}=await requirePermission('series.manage');
 const episodeId=uuid.parse(val(f,'episode_id'));
 const contentId=uuid.parse(val(f,'content_id'));
 const {data,error}=await c.from('episode_content').delete().eq('episode_id',episodeId).eq('content_id',contentId).select('episode_id').maybeSingle();
 if(error)return fail('/series',error.message);
 if(!data)return fail('/series','Link not found');
 redirect('/series?ok=1');
}

export async function deleteEpisode(f:FormData){
 const {c}=await requirePermission('series.manage');
 const id=uuid.parse(val(f,'episode_id'));
 if(val(f,'confirm')!=='نعم')return fail('/series','Confirmation required');
 const linked=await c.from('episode_content').select('content_id').eq('episode_id',id).limit(1);
 if(linked.error)return fail('/series',linked.error.message);
 if(linked.data?.length)return fail('/series','Episode has linked content');
 const {error}=await c.from('series_episodes').delete().eq('id',id).select('id').single();
 if(error)return fail('/series',error.message);
 redirect('/series?ok=1');
}

export async function saveLive(f:FormData){const {c}=await requirePermission('settings.manage');const active=f.has('active');const raw=val(f,'url');const id=raw?youtubeId(raw):null;if((raw&&!id)||(active&&!id))return fail('/settings','Invalid YouTube URL');const title=val(f,'title').slice(0,200)||'البث المباشر';const {error}=await c.from('site_settings').upsert({key:'live_stream',value:{id,title,active},is_public:true,updated_at:new Date().toISOString()});if(error)return fail('/settings',error.message);redirect('/settings?ok=1');}


export async function saveAdminRole(f:FormData){
 const {c}=await requireOwner();
 const id=opt(f,'id');
 const slug=val(f,'slug');
 const name=z.string().min(2).max(100).parse(val(f,'name'));
 const description=val(f,'description').slice(0,1000);
 const permissions=f.getAll('permissions').map(String);
 if(permissions.length===0)return fail('/roles','Select at least one permission');
 if(id&&!uuid.safeParse(id).success)return fail('/roles','Invalid role');
 const safeSlug=slug||`custom-${randomUUID().slice(0,12)}`;
 const {error}=await c.rpc('admin_save_role',{p_id:id||null,p_slug:safeSlug,p_name:name,p_description:description,p_permissions:permissions});
 if(error)return fail('/roles',error.message);
 redirect('/roles?ok=1');
}

export async function assignAdminRole(f:FormData){
 const {c}=await requireOwner();
 const userIdResult=uuid.safeParse(val(f,'user_id')),roleIdResult=uuid.safeParse(val(f,'role_id'));
 const state=val(f,'active');
 if(!userIdResult.success||!roleIdResult.success||!['true','false'].includes(state))return fail('/administrators','Invalid fields');
 const userId=userIdResult.data,roleId=roleIdResult.data,active=state==='true';
 const {error}=await c.rpc('admin_assign_role',{p_user_id:userId,p_role_id:roleId,p_active:active});
 if(error)return fail('/administrators',error.message);
 redirect('/administrators?ok=1');
}

export async function createAdminInvite(f:FormData){
 const {c}=await requireOwner();
 const email=z.string().email().max(254).parse(val(f,'email')).toLowerCase();
 const roleId=uuid.parse(val(f,'role_id'));
 const token=randomBytes(32).toString('hex');
 const tokenHash=createHash('sha256').update(token).digest('hex');
 const {error}=await c.rpc('admin_create_invitation',{p_email:email,p_role_id:roleId,p_token_hash:tokenHash});
 if(error)return fail('/administrators',error.message);
 redirect(`/administrators?invite=${token}`);
}

export async function revokeAdminInvite(f:FormData){
 const {c}=await requireOwner();
 const id=uuid.parse(val(f,'id'));
 const {error}=await c.rpc('admin_revoke_invitation',{p_id:id});
 if(error)return fail('/administrators',error.message);
 redirect('/administrators?ok=1');
}

export async function acceptAdminInvite(f:FormData){
 const token=z.string().regex(/^[a-f0-9]{64}$/).parse(val(f,'token'));
 const c=await supabase();
 const {data,error:userError}=await c.auth.getUser();
 if(userError||!data.user)redirect('/login');
 const tokenHash=createHash('sha256').update(token).digest('hex');
 const {error}=await c.rpc('admin_accept_invitation',{p_token_hash:tokenHash});
 if(error)return fail('/accept-invite?token='+token,error.message);
 redirect('/mfa');
}


export async function saveScholarProfile(f:FormData){
 const {c}=await requireOwner();
 const parsed=z.object({
  name:z.string().trim().min(2).max(150),
  title:z.string().trim().max(150),
  short_bio:z.string().trim().max(600),
  biography:z.string().trim().max(12000),
  portrait_id:uuid.nullable(),image_ids:z.array(uuid).max(12),attachment_ids:z.array(uuid).max(12),
  ...Object.fromEntries(['upbringing','studies','teachers','credentials','scholarship','works','activities','additional'].map(key=>[key,z.string().trim().max(12000)]))
 }).safeParse({
  name:val(f,'name'),title:val(f,'title'),short_bio:val(f,'short_bio'),
  biography:val(f,'biography'),portrait_id:opt(f,'portrait_id'),image_ids:[...new Set(f.getAll('image_ids').map(String))],attachment_ids:[...new Set(f.getAll('attachment_ids').map(String))],
  ...Object.fromEntries(['upbringing','studies','teachers','credentials','scholarship','works','activities','additional'].map(key=>[key,val(f,key)]))
 });
 if(!parsed.success)return fail('/settings','Invalid scholar profile');
 if(parsed.data.portrait_id){
  const {data,error}=await c.from('media_assets').select('mime_type,status,provider').eq('id',parsed.data.portrait_id).maybeSingle();
  if(error||!data||!['image/jpeg','image/png','image/webp'].includes(data.mime_type)||data.status!=='Ready'||!['supabase','r2'].includes(data.provider))return fail('/settings','Invalid scholar portrait');
 }
 for(const [ids,types] of [[parsed.data.image_ids,['image/jpeg','image/png','image/webp']],[parsed.data.attachment_ids,['application/pdf']]] as const){
  if(!ids.length)continue;
  const {data,error}=await c.from('media_assets').select('id').in('id',ids).eq('status','Ready').in('provider',['supabase','r2']).in('mime_type',types);
  if(error||data?.length!==ids.length)return fail('/settings','Invalid profile attachments');
 }
 const {error}=await c.from('site_settings').upsert({
  key:'scholar_profile',value:parsed.data,is_public:true,updated_at:new Date().toISOString()
 });
 if(error)return fail('/settings',error.message);
 redirect('/settings?scholar=1');
}

export async function savePlatformSettings(f:FormData){
 const {c}=await requireOwner();
 const parsed=z.object({title:z.string().trim().min(2).max(120),description:z.string().trim().min(20).max(220)}).safeParse({title:val(f,'seo_title'),description:val(f,'seo_description')});
 if(!parsed.success)return fail('/settings','Invalid fields');
 const keywords=val(f,'seo_keywords').split(',').map(x=>x.trim()).filter(Boolean);
 if(keywords.length>20||keywords.some(x=>x.length>50))return fail('/settings','Invalid fields');
 const seo={title:parsed.data.title,description:parsed.data.description,keywords};
 const registration={enabled:f.has('registration_enabled')};
 const now=new Date().toISOString();
 const {error:seoError}=await c.from('site_settings').upsert({key:'site_seo',value:seo,is_public:true,updated_at:now});
 if(seoError)return fail('/settings',seoError.message);
 const {error:registrationError}=await c.from('site_settings').upsert({key:'registration_settings',value:registration,is_public:true,updated_at:now});
 if(registrationError)return fail('/settings',registrationError.message);
 redirect('/settings?ok=1');
}
