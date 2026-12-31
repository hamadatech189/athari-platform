import {StateCard} from '@athari/shared/ui';
import {notFound} from 'next/navigation';
import Link from 'next/link';
import Image from 'next/image';
import {requireOwner,requirePermission,can} from '../../../lib/access';
import {checked,routes,type Kind} from '../../../lib/manage';
import {ContentList,Notice} from '../content-list';
import {taxonomy,homepage,series,episode,linkEpisode,updateEpisode,unlinkEpisodeContent,deleteEpisode,saveLive,assignAdminRole,saveAdminRole,savePlatformSettings,saveScholarProfile} from '../actions';
import {FilePicker} from '../file-picker';
import {PlatformReports} from '../platform-reports';
import {PlatformUsers} from '../platform-users';
import {createStaffAccount,removeStaffAccess} from '../staff-actions';
import {StaffPermissionEditor} from '../staff-permissions';
import {MediaBulkUpload} from '../media-bulk-upload';
import {r2Config,signR2} from '../../../lib/r2-sign.mjs';
import {mediaUsageHref} from '../../../lib/media-usage-link.mjs';

type Params=Record<string,string|string[]|undefined>;
type AdminAccountRow={
 id:string;email:string;display_name:string|null;role_slug:string|null;role_name:string|null;
 active:boolean;last_sign_in_at:string|null;created_at:string;
};
const scalar=(v:string|string[]|undefined)=>typeof v==='string'?v:'';

function SeriesForm({r,cats,images}:{r?:Record<string,unknown>;cats:{id:string;name:string}[];images:{id:string;name:string}[]}){
 const s=(k:string)=>String(r?.[k]??'');
 return <form action={series} className="m-form"><input type="hidden" name="id" value={s('id')}/><label>العنوان<input name="title" defaultValue={s('title')} required/></label><label>الرابط المختصر<input name="slug" defaultValue={s('slug')}/></label><FilePicker field="cover_id" label="غلاف السلسلة" current={s('cover_id')} options={images} accept="image/jpeg,image/png,image/webp"/><label>الوصف<textarea name="description" defaultValue={s('description')}/></label><label>اسم الشيخ<input name="speaker" defaultValue={s('speaker')||'الشيخ إمام بن علي الأثري'} required/></label><label>التصنيف<select name="category_id" defaultValue={s('category_id')}><option value="">بدون تصنيف</option>{cats.map(x=><option key={x.id} value={x.id}>{x.name}</option>)}</select></label><div className="m-grid"><label>ترتيب العرض<input type="number" name="display_order" defaultValue={s('display_order')||'0'}/></label><label>البداية<input type="date" name="starts_on" defaultValue={s('starts_on')}/></label><label>النهاية<input type="date" name="ends_on" defaultValue={s('ends_on')}/></label></div>{r&&<label>الحالة<select name="status" defaultValue={s('status')}><option value="Draft">مسودة</option><option value="Published">منشور</option></select></label>}<button>{r?'حفظ السلسلة':'إنشاء مسودة'}</button></form>;
}

async function MediaPage({sp}:{sp:Params}){
 const identity=await requirePermission('media.manage');
 const {c,role}=identity;
 const q=scalar(sp.q).trim().slice(0,120);
 const status=['Ready','Queued','Processing','Failed','Uploaded'].includes(scalar(sp.status))?scalar(sp.status):'';
 const provider=['supabase','r2','youtube'].includes(scalar(sp.provider))?scalar(sp.provider):'';
 let query=c.from('media_assets').select('id,object_path,mime_type,size_bytes,status,provider,bucket,created_at,width,height,duration_seconds').order('created_at',{ascending:false}).limit(200);
 if(q)query=query.ilike('object_path',`%${q.replace(/[%_,]/g,' ').slice(0,80)}%`);
 if(status)query=query.eq('status',status);
 if(provider)query=query.eq('provider',provider);
 const rows=checked(await query)??[];
 const usageResult=rows.length?await c.rpc('admin_media_usage',{p_assets:rows.map(x=>x.id)}):{data:[],error:null};
 const usage=(usageResult.error?[]:(usageResult.data??[])) as {asset_id:string;reference_type:string;reference_id:string|null;title:string;href:string}[];
 const quota=role==='OWNER'?await c.rpc('r2_storage_usage'):null;
 const previews=await Promise.all(rows.map(async asset=>{
  if(asset.provider==='youtube')return `https://i.ytimg.com/vi/${asset.object_path}/hqdefault.jpg`;
  if(asset.provider==='r2'){
   try{const cfg=r2Config();return cfg.bucket===asset.bucket?signR2({...cfg,path:asset.object_path,expires:300}):null;}catch{return null;}
  }
  if(asset.provider==='supabase'){
   const {data,error}=await c.storage.from(asset.bucket).createSignedUrl(asset.object_path,300);
   return error?null:data.signedUrl;
  }
  return null;
 }));
 return <><h1>مكتبة الوسائط</h1><p>إدارة الملفات المسجلة، معاينة الملفات المسموح بها، والاطلاع على المواد التي تستخدم كل ملف. لا يتوفر حذف مباشر هنا لحماية الملفات المرتبطة بالمحتوى.</p>
 <MediaBulkUpload/>
 <section className="m-card"><h2>البحث والتصفية</h2><form method="get" action="/media" className="m-form"><label>اسم الملف أو مساره<input name="q" defaultValue={q} maxLength={120} placeholder="ابحث باسم الملف..."/></label><div className="m-grid"><label>الحالة<select name="status" defaultValue={status}><option value="">كل الحالات</option>{['Ready','Queued','Processing','Failed','Uploaded'].map(x=><option key={x} value={x}>{x}</option>)}</select></label><label>مزود التخزين<select name="provider" defaultValue={provider}><option value="">كل المزودين</option><option value="supabase">Supabase</option><option value="r2">R2</option><option value="youtube">YouTube</option></select></label></div><div className="m-actions"><button type="submit">تطبيق الفلاتر</button><Link href="/media">مسح البحث</Link></div></form></section>
 {quota&&!quota.error&&<p>المساحة المحجوزة على R2: {(Number(quota.data)/1000000000).toFixed(3)} من 8 GB.</p>}
 <div className="m-card m-table" tabIndex={0} role="region" aria-label="جدول بيانات الإدارة، قابل للتمرير عند الحاجة"><p>عدد الملفات المعروضة: {rows.length} (بحد أقصى 200 نتيجة)</p><table data-mobile-cards="true" role="table"><thead role="rowgroup"><tr role="row"><th scope="col" role="columnheader">معاينة</th><th scope="col" role="columnheader">الملف</th><th scope="col" role="columnheader">المزود والنوع</th><th scope="col" role="columnheader">الحجم والأبعاد</th><th scope="col" role="columnheader">الحالة</th><th scope="col" role="columnheader">الاستخدام</th></tr></thead><tbody role="rowgroup">{rows.map((x,i)=>{const refs=usage.filter(r=>r.asset_id===x.id);const preview=previews[i];return <tr role="row" key={x.id}><td data-label="معاينة" role="cell">{preview&&x.mime_type.startsWith('image/')?<a href={preview} target="_blank" rel="noreferrer"><Image src={preview} alt="معاينة الملف" width={76} height={76} unoptimized style={{width:76,height:76,objectFit:'cover',borderRadius:8}}/></a>:x.provider==='youtube'&&preview?<a href={`https://www.youtube.com/watch?v=${x.object_path}`} target="_blank" rel="noreferrer"><Image src={preview} alt="صورة فيديو YouTube" width={76} height={56} unoptimized style={{width:76,height:56,objectFit:'cover',borderRadius:8}}/></a>:preview?<a href={preview} target="_blank" rel="noreferrer">فتح معاينة الملف</a>:<span>—</span>}</td><td data-label="الملف" role="cell"><strong>{x.object_path}</strong><small dir="ltr">{new Date(x.created_at).toLocaleString('ar-EG')}</small></td><td data-label="المزود والنوع" role="cell">{x.provider}<small dir="ltr">{x.mime_type}</small></td><td data-label="الحجم والأبعاد" role="cell">{x.size_bytes==null?'خارجي':`${(Number(x.size_bytes)/1048576).toFixed(2)} MB`}{x.width&&x.height?<small dir="ltr">{x.width} × {x.height}</small>:null}{x.duration_seconds?<small>{Math.round(Number(x.duration_seconds))} ثانية</small>:null}</td><td data-label="الحالة" role="cell">{x.status}</td><td data-label="الاستخدام" role="cell">{refs.length?<details><summary>{refs.length} ارتباط</summary><ul>{refs.map((r,j)=><li key={`${r.reference_type}-${r.reference_id??j}`}><span>{r.reference_type}: </span>{mediaUsageHref(r)?<Link href={mediaUsageHref(r)!}>{r.title}</Link>:<span>{r.title}</span>}</li>)}</ul></details>:<span>{usageResult.error?'تعذر التحقق من الاستخدام':'غير مستخدم حسب العلاقات المسجلة'}</span>}</td></tr>;})}</tbody></table>{!rows.length&&<StateCard title="لا توجد ملفات تطابق البحث" description="جرّب البحث باسم مختلف أو تصنيف آخر." />}{usageResult.error&&<p className="m-error">تعذر تحميل علاقات الملفات. تأكد من تنفيذ تحديث قاعدة بيانات المرحلة السادسة.</p>}</div></>;
}
async function SeriesPage({sp}:{sp:Params}){
 const identity=await requirePermission('series.manage');
 const {c,role,user}=identity;
 let q=c.from('scientific_series').select('*').is('deleted_at',null).order('display_order').limit(100);
 if(role==='PUBLISHER'&&!can(identity,'content.edit_all'))q=q.eq('created_by',user.id);
 const rows=checked(await q)??[];
 const cats=checked(await c.from('categories').select('id,name').order('name'))??[];
 let imageQuery=c.from('media_assets').select('id,object_path').eq('status','Ready').in('mime_type',['image/jpeg','image/png','image/webp']).limit(100);
 if(role==='PUBLISHER'&&!can(identity,'content.edit_all'))imageQuery=imageQuery.eq('created_by',user.id);
 const images=(checked(await imageQuery)??[]).map(x=>({id:String(x.id),name:String(x.object_path)}));
 const episodes=rows.length?checked(await c.from('series_episodes').select('id,series_id,title,position').in('series_id',rows.map(x=>x.id)).order('position').limit(500))??[]:[];
 const materials=checked(await c.from('content_items').select('id,title').is('deleted_at',null).order('title').limit(200))??[];
 const links=episodes.length?checked(await c.from('episode_content').select('episode_id,content_id').in('episode_id',episodes.map(x=>x.id)))??[]:[];
 return <><h1>السلاسل العلمية</h1><Notice params={sp}/><details className="m-card"><summary>إنشاء سلسلة جديدة</summary><SeriesForm cats={cats} images={images}/></details>{rows.map(r=><details className="m-card" key={r.id}><summary>{r.title} — {r.status}</summary><SeriesForm r={r} cats={cats} images={images}/><h2>الحلقات</h2>{episodes.filter(e=>e.series_id===r.id).map(e=>{const episodeLinks=links.filter(l=>l.episode_id===e.id);return <div className="m-card" key={e.id}><form className="m-form" action={updateEpisode}><input type="hidden" name="episode_id" value={e.id}/><div className="m-grid"><label>عنوان الحلقة<input name="title" defaultValue={e.title} required maxLength={500}/></label><label>ترتيب الحلقة<input type="number" name="position" min="1" max="100000" defaultValue={e.position} required/></label></div><button>حفظ بيانات الحلقة</button></form><h3>المواد المرتبطة</h3>{episodeLinks.length?episodeLinks.map(l=><div className="m-actions" key={`${l.episode_id}-${l.content_id}`}><span>{materials.find(m=>m.id===l.content_id)?.title??'مادة مرتبطة'}</span><form action={unlinkEpisodeContent}><input type="hidden" name="episode_id" value={e.id}/><input type="hidden" name="content_id" value={l.content_id}/><button type="submit">فك الارتباط</button></form></div>):<p>لا توجد مواد مرتبطة.</p>}<form className="m-form" action={linkEpisode}><input type="hidden" name="episode_id" value={e.id}/><label>ربط مادة<select name="content_id" required><option value="">اختر المادة</option>{materials.filter(m=>!episodeLinks.some(l=>l.content_id===m.id)).map(m=><option key={m.id} value={m.id}>{m.title}</option>)}</select></label><button>ربط</button></form>{episodeLinks.length===0&&<form className="m-form" action={deleteEpisode}><input type="hidden" name="episode_id" value={e.id}/><label>اكتب نعم لحذف الحلقة<input name="confirm" required/></label><button type="submit">حذف الحلقة الفارغة</button></form>}</div>})}<form className="m-form m-card" action={episode}><input type="hidden" name="series_id" value={r.id}/><label>عنوان الحلقة<input name="title" required/></label><label>الترتيب<input type="number" name="position" min="1" required/></label><button>إضافة حلقة</button></form></details>)}{!rows.length&&<StateCard title="لا توجد سلاسل علمية" description="أضف سلسلة جديدة لتنظيم الحلقات والمواد المرتبطة." />}</>;
}

async function TaxonomyPage({section,sp}:{section:'categories'|'tags';sp:Params}){
 const {c}=await requirePermission('taxonomy.manage');
 const rows=checked(await c.from(section).select('*').order('name').limit(500))??[];
 const images=section==='categories'?(checked(await c.from('media_assets').select('id,object_path').eq('status','Ready').in('mime_type',['image/jpeg','image/png','image/webp']).limit(100))??[]).map(x=>({id:String(x.id),name:String(x.object_path)})):[];
 const parentOptions=section==='categories'?rows as {id:string;name:string;parent_id:string|null}[]:[];
 return <><h1>{section==='categories'?'التصنيفات':'الكلمات المفتاحية'}</h1><Notice params={sp}/><form action={taxonomy} className="m-form m-card"><input type="hidden" name="table" value={section}/><label>الاسم<input name="name" required/></label>{section==='categories'&&<><label>التصنيف الأب (اختياري)<select name="parent_id" defaultValue=""><option value="">تصنيف رئيسي</option>{parentOptions.map(x=><option key={x.id} value={x.id}>{x.name}</option>)}</select></label><label>الرابط المختصر<input name="slug"/></label><FilePicker field="cover_id" label="صورة التصنيف" current="" options={images} accept="image/jpeg,image/png,image/webp"/></>}<button>إضافة</button></form>{rows.map(x=><form key={x.id} className="m-form m-card" action={taxonomy}><input type="hidden" name="table" value={section}/><input type="hidden" name="id" value={x.id}/><label>الاسم<input name="name" defaultValue={x.name} required/></label>{section==='categories'&&<><label>التصنيف الأب<select name="parent_id" defaultValue={x.parent_id??''}><option value="">تصنيف رئيسي</option>{parentOptions.filter(p=>p.id!==x.id).map(p=><option key={p.id} value={p.id}>{p.name}</option>)}</select></label><label>الرابط المختصر<input name="slug" defaultValue={x.slug}/></label><FilePicker field="cover_id" label="صورة التصنيف" current={x.cover_id??''} options={images} accept="image/jpeg,image/png,image/webp"/></>}<button>حفظ التعديل</button></form>)}</>;
}

async function ReportsPage(){return <PlatformReports/>;}
async function UsersPage({sp}:{sp:Params}){return <PlatformUsers sp={sp}/>;}

async function AdministratorsPage({sp}:{sp:Params}){
 const identity=await requirePermission('admins.manage');
 const {c,role}=identity;
 const isOwner=role==='OWNER';
 const accounts=(checked(await c.rpc('admin_team_accounts'))??[]) as AdminAccountRow[];
 const roles=isOwner?((checked(await c.rpc('admin_roles_catalog'))??[]) as AdminRoleRow[]):[];
 const assignable=roles.filter(r=>r.assignable&&r.slug!=='owner');
 const selected=isOwner?accounts.find(x=>x.id===scalar(sp.staff)&&x.role_slug!=='owner'):undefined;
 return <><h1>إدارة المشرفين والصلاحيات</h1><Notice params={sp}/>
 {!isOwner&&<section className="m-card"><h2>فريق الإدارة</h2><p>إنشاء المشرفين وإسناد الأدوار متاح لمالك المنصة فقط.</p></section>}
 {isOwner&&<section className="m-card"><h2>إضافة مشرف مباشرة</h2>
  <p className="m-muted">لا يُرسل بريد إلكتروني ولا رابط دعوة. أدخل بيانات المشرف وكلمة المرور الأولية ثم شاركها معه عبر قناة آمنة. يُلزم بتغييرها بعد إعداد التحقق الثنائي.</p>
  {sp.created&&<p role="status" className="m-ok">أُنشئ حساب المشرف بنجاح وأصبح جاهزًا لتسجيل الدخول.</p>}
  {sp.removed&&<p role="status" className="m-ok">تم إلغاء وصول المشرف للإدارة مع الاحتفاظ بالمواد العلمية وسجل النشاط.</p>}
  {sp.error&&<p role="alert" className="m-error">تعذر إنشاء الحساب. تحقق من اسم المستخدم وكلمة المرور والدور، أو من إعدادات خدمة المصادقة.</p>}
  <form action={createStaffAccount} className="m-form">
   <label>اسم المشرف<input name="name" autoComplete="off" minLength={2} maxLength={160} required/></label>
   <label>اسم المستخدم (حروف إنجليزية وأرقام)<input name="username" dir="ltr" autoCapitalize="none" pattern="[a-zA-Z][a-zA-Z0-9._-]{2,31}" minLength={3} maxLength={32} autoComplete="off" required/></label>
   <label>كلمة المرور الأولية<input name="password" type="password" autoComplete="new-password" minLength={12} maxLength={72} required/></label>
   <label>الدور الإداري<select name="role_id" required defaultValue=""><option value="" disabled>اختر الدور</option>{assignable.map(r=><option key={r.id} value={r.id}>{r.name}</option>)}</select></label>
   <button type="submit">إضافة المشرف</button>
  </form>
 </section>}
 <section className="m-card"><h2>المسؤولون الحاليون</h2><div className="m-table" tabIndex={0} role="region" aria-label="جدول بيانات الإدارة، قابل للتمرير عند الحاجة"><table data-mobile-cards="true" role="table"><thead role="rowgroup"><tr role="row"><th scope="col" role="columnheader">الاسم</th><th scope="col" role="columnheader">اسم المستخدم / البريد</th><th scope="col" role="columnheader">الدور</th><th scope="col" role="columnheader">الحالة</th><th scope="col" role="columnheader">آخر دخول</th><th scope="col" role="columnheader">تعديل الإسناد</th></tr></thead><tbody role="rowgroup">{accounts.map(a=><tr role="row" key={a.id}><td data-label="الاسم" role="cell">{a.display_name||'—'}</td><td data-label="اسم المستخدم / البريد" role="cell" dir="ltr">{a.email.endsWith('@staff.imam-alathri.cc')?a.email.slice(0,-'@staff.imam-alathri.cc'.length):a.email}</td><td data-label="الدور" role="cell">{a.role_name??a.role_slug??'—'}</td><td data-label="الحالة" role="cell">{a.active?'نشط':'موقوف'}</td><td data-label="آخر دخول" role="cell">{a.last_sign_in_at?new Date(a.last_sign_in_at).toLocaleString('ar-EG'):'—'}</td><td data-label="تعديل الإسناد" role="cell">{a.role_slug==='owner'?<strong>محمي</strong>:isOwner?<><form action={assignAdminRole} className="m-form"><input type="hidden" name="user_id" value={a.id}/><select name="role_id" defaultValue={roles.find(r=>r.slug===a.role_slug)?.id??''} required>{assignable.map(r=><option key={r.id} value={r.id}>{r.name}</option>)}</select><select name="active" defaultValue={a.active?'true':'false'}><option value="true">تفعيل</option><option value="false">تعطيل</option></select><button>حفظ الدور والحالة</button><Link href={`/administrators?staff=${a.id}`}>تخصيص صلاحياته</Link></form>
 <details className="m-card"><summary>إزالة المشرف من الإدارة</summary>
  <form action={removeStaffAccess} className="m-form">
   <input type="hidden" name="user_id" value={a.id}/>
   <p>سيُمنع هذا الحساب من الدخول وتُلغى جميع صلاحياته الإدارية، ولن تُحذف المواد العلمية أو السجلات التي أنشأها.</p>
   <label><input type="checkbox" name="confirm" required/> أؤكد إلغاء صلاحيات هذا المشرف</label>
   <button type="submit">تأكيد إزالة المشرف</button>
  </form>
 </details></>:<span>للقراءة فقط</span>}</td></tr>)}</tbody></table>{!accounts.length&&<p>لا يوجد مسؤولون مسجلون.</p>}</div></section>
 {isOwner&&selected&&<StaffPermissionEditor userId={selected.id} name={selected.display_name||selected.email}
  basePermissions={roles.find(r=>r.slug===selected.role_slug)?.permissions??[]}/>}
</>;
}

type AdminRoleRow={id:string;slug:string;name:string;description:string;is_system:boolean;assignable:boolean;permissions:string[]};
type PermissionRow={permission_key:string;label:string;group_name:string};
const RoleForm=({r,groups,delegablePermissions}:{r?:AdminRoleRow;groups:string[];delegablePermissions:PermissionRow[]})=><form action={saveAdminRole} className="m-form m-card"><input type="hidden" name="id" value={r?.id??''}/>{!r&&<label>معرّف الدور بالإنجليزية (اختياري)<input name="slug" placeholder="custom-editor"/></label>}<label>اسم الدور<input name="name" defaultValue={r?.name??''} required/></label><label>الوصف<textarea name="description" defaultValue={r?.description??''}/></label>{groups.map(group=><fieldset key={group}><legend>{group}</legend>{delegablePermissions.filter(p=>p.group_name===group).map(p=><label key={p.permission_key}><input type="checkbox" name="permissions" value={p.permission_key} defaultChecked={r?.permissions.includes(p.permission_key)??false}/>{p.label} <small dir="ltr">{p.permission_key}</small></label>)}</fieldset>)}<button>{r?'حفظ صلاحيات الدور':'إنشاء دور مخصص'}</button></form>;

async function RolesPage({sp}:{sp:Params}){
 const {c}=await requireOwner();
 const roles=(checked(await c.rpc('admin_roles_catalog'))??[]) as AdminRoleRow[];
 const permissions=(checked(await c.rpc('admin_permission_catalog'))??[]) as PermissionRow[];
 const delegablePermissions=permissions.filter(p=>!['admins.manage','roles.manage','settings.manage','operations.manage'].includes(p.permission_key));
 const groups=[...new Set(delegablePermissions.map(p=>p.group_name))];
 const editable=roles.filter(r=>r.slug!=='owner');
 return <><h1>الأدوار والصلاحيات</h1><Notice params={sp}/><p>لا يمكن إنشاء دور بديل للمالك أو تفويض صلاحيات إدارة الأدوار وفريق الإدارة والإعدادات والتشغيل إلى الأدوار المخصصة.</p><section className="m-card"><h2>إنشاء دور مخصص</h2><RoleForm groups={groups} delegablePermissions={delegablePermissions}/></section><h2>الأدوار الحالية</h2>{editable.map(r=><details className="m-card" key={r.id}><summary>{r.name} — {r.is_system?'دور أساسي':'دور مخصص'}</summary><RoleForm r={r} groups={groups} delegablePermissions={delegablePermissions}/></details>)}</>;
}

async function AuditPage(){
 const {c}=await requirePermission('audit.view');
 const rows=checked(await c.from('audit_logs').select('*').order('created_at',{ascending:false}).limit(100))??[];
 return <><h1>سجل النشاط</h1><p>أحدث 100 عملية مسجلة؛ للقراءة فقط.</p>{rows.map(x=><details className="m-card" key={x.id}><summary>{x.action} — {x.table_name} — {new Date(x.created_at).toLocaleString('ar-EG')}</summary><p>المسؤول: {x.actor_id??'النظام'}</p><pre className="m-pre">{JSON.stringify({before:x.old_data,after:x.new_data},null,2)}</pre></details>)}{!rows.length&&<StateCard title="لا توجد عمليات مسجلة" description="ستظهر العمليات الإدارية المحفوظة هنا." />}</>;
}

async function SettingsPage({sp}:{sp:Params}){
 const {c}=await requireOwner();
 const [setting,liveRow,seoRow,registrationRow,scholarRow,imageRows]=await Promise.all([
  c.from('site_settings').select('value').eq('key','homepage_sections').maybeSingle(),
  c.from('site_settings').select('value').eq('key','live_stream').maybeSingle(),
  c.from('site_settings').select('value').eq('key','site_seo').maybeSingle(),
  c.from('site_settings').select('value').eq('key','registration_settings').maybeSingle(),
  c.from('site_settings').select('value').eq('key','scholar_profile').maybeSingle(),
  c.from('media_assets').select('id,object_path,mime_type,status').in('mime_type',['image/jpeg','image/png','image/webp','application/pdf']).eq('status','Ready').in('provider',['supabase','r2']).order('created_at',{ascending:false}).limit(200)
 ]);
 if(setting.error||liveRow.error||seoRow.error||registrationRow.error||scholarRow.error||imageRows.error)throw new Error('تعذر تحميل إعدادات المنصة');
 const live=liveRow.data?.value as {id?:string;title?:string;active?:boolean}|null;
 const seo=(seoRow.data?.value??{}) as {title?:string;description?:string;keywords?:string[]};
 const registration=(registrationRow.data?.value??{}) as {enabled?:boolean};
 const scholar=(scholarRow.data?.value??{}) as {name?:string;title?:string;short_bio?:string;biography?:string;portrait_id?:string;image_ids?:string[];attachment_ids?:string[];[key:string]:string|string[]|undefined};
 const imageOptions=(imageRows.data??[]).filter(x=>x.mime_type.startsWith('image/')).map(x=>({id:x.id,name:x.object_path.split('/').pop()||x.id}));
 const keys=Array.isArray(setting.data?.value)?setting.data.value.join(','):'audio,video,books,transcripts,series,clips,fatwas';
 return <><h1>إعدادات المنصة</h1><Notice params={sp}/>
 <section className="m-card"><h2>الملف التعريفي للشيخ</h2><p>تظهر هذه البيانات في الصفحة الرئيسية وصفحة التعريف بالشيخ. أضف المعلومات الموثقة فقط، وارفع الصورة أولًا من مكتبة الوسائط ثم اخترها هنا.</p><form className="m-form" action={saveScholarProfile}>
 <label>الاسم<input name="name" defaultValue={scholar.name??'الشيخ إمام بن علي الأثري'} maxLength={150} required/></label>
 <label>الصفة أو التعريف المختصر<input name="title" defaultValue={scholar.title??''} maxLength={150}/></label>
 <label>نبذة مختصرة<textarea name="short_bio" defaultValue={scholar.short_bio??''} maxLength={600}/></label>
 <label>السيرة أو النبذة الموسعة<textarea name="biography" defaultValue={scholar.biography??''} maxLength={12000}/></label>
 {Object.entries({upbringing:'النشأة',studies:'طلب العلم',teachers:'الشيوخ',credentials:'الإجازات والمؤهلات',scholarship:'الجهود العلمية والدعوية',works:'المؤلفات',activities:'الأنشطة العلمية',additional:'معلومات إضافية'}).map(([key,label])=><label key={key}>{label}<textarea name={key} defaultValue={String(scholar[key]??'')} maxLength={12000} placeholder="اتركه فارغًا إن لم تتوفر معلومات موثقة"/></label>)}
 <FilePicker field="portrait_id" label="الصورة الشخصية" current={scholar.portrait_id??''} options={imageOptions} accept="image/jpeg,image/png,image/webp"/>
 <p>تنسيق النص: ابدأ السطر بـ ## لعنوان فرعي، أو - لقائمة، أو &gt; لاقتباس، واترك سطرًا فارغًا بين الفقرات. الروابط بصيغة [العنوان](https://example.com).</p>
 <fieldset><legend>صور عامة إضافية (حتى 12)</legend>{imageOptions.map(x=><label key={x.id}><input type="checkbox" name="image_ids" value={x.id} defaultChecked={scholar.image_ids?.includes(x.id)}/>{x.name}</label>)}</fieldset>
 <fieldset><legend>مرفقات PDF عامة (حتى 12)</legend>{(imageRows.data??[]).filter(x=>x.mime_type==='application/pdf').map(x=><label key={x.id}><input type="checkbox" name="attachment_ids" value={x.id} defaultChecked={scholar.attachment_ids?.includes(x.id)}/>{x.object_path.split('/').pop()}</label>)}</fieldset>
 <p>لا تختَر إلا الصور والملفات المصرح للعامة بالاطلاع عليها.</p>
 <button>حفظ الملف التعريفي</button></form></section>
 <section className="m-card"><h2>إعدادات SEO الرئيسية</h2><form className="m-form" action={savePlatformSettings}><label>عنوان المنصة في نتائج البحث<input name="seo_title" defaultValue={seo.title??'تراث الشيخ إمام بن علي الأثري'} maxLength={120} required/></label><label>الوصف العام لمحركات البحث<textarea name="seo_description" defaultValue={seo.description??'منصة لحفظ ونشر التراث العلمي والدعوي للشيخ إمام بن علي الأثري.'} maxLength={220} minLength={20} required/></label><label>الكلمات المفتاحية (افصل بينها بفاصلة)<input name="seo_keywords" defaultValue={Array.isArray(seo.keywords)?seo.keywords.join(', '):''} maxLength={1000}/></label><label><input type="checkbox" name="registration_enabled" defaultChecked={registration.enabled!==false}/> السماح بإنشاء حسابات جديدة</label><p>عند إيقاف التسجيل، لن يتمكن الزوار الجدد من إنشاء حساب، وتظل الحسابات الحالية قادرة على تسجيل الدخول.</p><button>حفظ إعدادات SEO والتسجيل</button></form></section><section className="m-card"><h2>ترتيب مجموعات الصفحة الرئيسية</h2><form className="m-form" action={homepage}><p>اكتب رموز الأقسام المراد عرض أحدث موادها بالترتيب، وافصل بينها بفاصلة إنجليزية. حذف رمز يخفي مجموعة أحدث المواد فقط ولا يحذف القسم أو محتواه.</p><p dir="ltr">audio, video, books, transcripts, series, clips, fatwas</p><label>ترتيب مجموعات الصفحة الرئيسية<input name="sections" defaultValue={keys}/></label><button>حفظ إعدادات العرض</button></form></section><section className="m-card"><h2>البث المباشر</h2><form action={saveLive} className="m-form"><label>عنوان البث<input name="title" defaultValue={live?.title??''}/></label><label>رابط YouTube<input name="url" type="url" defaultValue={live?.id?`https://www.youtube.com/watch?v=${live.id}`:''}/></label><label><input type="checkbox" name="active" defaultChecked={live?.active??false}/> إتاحة البث على المنصة</label><button>حفظ إعدادات البث</button></form></section></>;
}

export default async function Page({params,searchParams}:{params:Promise<{section:string}>;searchParams:Promise<Params>}){
 const {section}=await params;const sp=await searchParams;
 if(Object.hasOwn(routes,section))return <ContentList params={sp} kind={routes[section as keyof typeof routes] as Kind}/>;
 if(section==='media')return <MediaPage sp={sp}/>;
 if(section==='series')return <SeriesPage sp={sp}/>;
 if(section==='categories'||section==='tags')return <TaxonomyPage section={section} sp={sp}/>;
 if(section==='users')return <UsersPage sp={sp}/>;
 if(section==='reports')return <ReportsPage/>;
 if(section==='administrators')return <AdministratorsPage sp={sp}/>;
 if(section==='roles')return <RolesPage sp={sp}/>;
 if(section==='audit-logs')return <AuditPage/>;
 if(section==='settings')return <SettingsPage sp={sp}/>;
 notFound();
}
