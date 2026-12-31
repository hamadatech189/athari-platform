import Link from 'next/link';
import {Library,Users,Megaphone,GraduationCap,ShieldCheck,Settings,ArrowUpLeft,FileText,ClipboardCheck,CheckCircle2,Archive} from 'lucide-react';
import Layout from '../(manage)/layout';
import {requirePermission,can} from '../../lib/access';
import {checked,kinds} from '../../lib/manage';
import {EducationOverview} from '../(manage)/education-overview';

export default async function Page(){
 const identity=await requirePermission('dashboard.view');
 const {c,role,user}=identity;
 const allowedKinds=(Object.keys(kinds) as (keyof typeof kinds)[]).filter(k=>can(identity,`content.manage.${k}`));
 const viewAll=can(identity,'content.view_all')||can(identity,'content.edit_all');
 const ownOnly=role==='PUBLISHER'&&!viewAll;
 const canReadContent=viewAll||allowedKinds.length>0;
 const states=['Draft','Pending','Published','Archived'];
 const statesLabels=['المسودات','قيد المراجعة','المنشور','المؤرشف'];
 const countJobs=allowedKinds.map(async k=>{
  let q=c.from('content_items').select('id',{count:'exact',head:true}).eq('kind',k).is('deleted_at',null);
  if(ownOnly)q=q.eq('created_by',user.id);
  const r=await q;checked(r);return [kinds[k],r.count??0] as [string,number];
 });
 const stateJobs=canReadContent?states.map(async status=>{
  let q=c.from('content_items').select('id',{count:'exact',head:true}).is('deleted_at',null).eq('status',status);
  if(!viewAll)q=q.in('kind',allowedKinds);
  if(ownOnly)q=q.eq('created_by',user.id);
  const r=await q;checked(r);return r.count??0;
 }):[];
 const seriesJob=can(identity,'series.manage')?(async()=>{let q=c.from('scientific_series').select('id',{count:'exact',head:true}).is('deleted_at',null);if(ownOnly)q=q.eq('created_by',user.id);const r=await q;checked(r);return r.count??0;})():Promise.resolve(null);
 const memberJob=role==='OWNER'?(async()=>{const r=await c.from('profiles').select('id',{count:'exact',head:true});checked(r);return r.count??0;})():Promise.resolve(null);
 const recentJob=canReadContent?(async()=>{let q=c.from('content_items').select('id,title,status,updated_at,kind').is('deleted_at',null).order('updated_at',{ascending:false}).limit(10);if(!viewAll)q=q.in('kind',allowedKinds);if(ownOnly)q=q.eq('created_by',user.id);return checked(await q)??[];})():Promise.resolve([]);
 const [counts,stateCounts,series,member,recent]=await Promise.all([Promise.all(countJobs),Promise.all(stateJobs),seriesJob,memberJob,recentJob]);
 const stats:[string,number][]=[...counts];
 if(series!==null)stats.unshift(['السلاسل العلمية',series]);
 if(member!==null)stats.push(['المستخدمون المسجلون',member]);
 const totalStates=stateCounts.reduce((sum,n)=>sum+n,0);
 const stateIcons=[FileText,ClipboardCheck,CheckCircle2,Archive];
 const quickLinks=[
  {href:"/content",label:"إدارة المحتوى",description:"المواد العلمية والنشر",permission:"content.view_all",icon:Library},
  {href:"/users",label:"المستخدمون",description:"الحسابات والأدوار",permission:"users.view",icon:Users},
  {href:"/announcements",label:"الشريط الإعلاني",description:"الحملات والتنبيهات",permission:"announcements.manage",icon:Megaphone},
  {href:"/courses",label:"التعليم",description:"الدورات والطلاب",permission:"courses.manage",icon:GraduationCap},
  {href:"/administrators",label:"المشرفون",description:"الإدارة والصلاحيات",permission:"admins.manage",icon:ShieldCheck},
  {href:"/operations",label:"الهوية والمظهر",description:"الصور والألوان وإعدادات الموقع",permission:null,icon:Settings},
 ].filter(x=>x.permission?can(identity,x.permission):role==="OWNER");
 return <Layout>
  <header className="edition-admin-intro"><span className="eyebrow">مركز إدارة التراث</span><h1>لوحة المعلومات</h1><p>{role==='OWNER'?'نظرة على إحصائيات المنصة الحالية من قاعدة البيانات.':'إحصائيات الأقسام التي تملك صلاحية إدارتها.'}</p><div className="m-actions">{allowedKinds[0]&&<Link className="m-btn" href={`/content/new?kind=${allowedKinds[0]}`}>إضافة مادة جديدة</Link>}{can(identity,'users.view')&&<Link href="/users">إدارة المستخدمين ←</Link>}</div></header>
  {quickLinks.length>0&&<section className="heritage-admin-quick"><div className="heritage-admin-section-title"><span className="eyebrow">مَسَاحَةُ العَمَلِ</span><h2>الوصول السريع</h2></div><div className="heritage-admin-quick-grid">{quickLinks.map(({icon:Icon,...item})=><Link href={item.href} key={item.href}><span className="heritage-admin-quick-icon"><Icon size={24} strokeWidth={1.6}/></span><span><strong>{item.label}</strong><small>{item.description}</small></span><ArrowUpLeft size={17} className="heritage-admin-arrow"/></Link>)}</div></section>}
  {stateCounts.length>0&&<section className="m-card edition-dashboard-group"><div className="royal-dashboard-heading"><h2>حالات النشر</h2><span>{totalStates.toLocaleString('ar-EG')} مادة</span></div><div className="m-grid royal-state-grid">{statesLabels.map((label,i)=>{const Icon=stateIcons[i];const count=stateCounts[i];const percent=totalStates?Math.round(count/totalStates*100):0;return <div className="m-stat royal-state-card" data-state={i} key={label}><span className="royal-stat-icon"><Icon size={21} strokeWidth={1.7} aria-hidden="true"/></span><span>{label}</span><strong>{count.toLocaleString('ar-EG')}</strong><div className="royal-stat-meter"><progress value={count} max={totalStates||1} aria-label={label+' من إجمالي المواد'}/><small>{percent.toLocaleString('ar-EG')}٪</small></div></div>})}</div></section>}
  {stats.length>0&&<section className="m-card edition-dashboard-group"><h2>مؤشرات الأرشيف والحسابات</h2><div className="m-grid">{stats.map(([label,n])=><div className="m-stat" key={label}>{label}<strong>{n.toLocaleString('ar-EG')}</strong></div>)}</div></section>}
  <EducationOverview identity={identity}/>
  <section className="m-card"><h2>أحدث التعديلات</h2>{recent.length?<ul className="edition-recent-list">{recent.map(r=><li key={r.id}><Link href={`/content/${r.id}`}>{r.title}</Link><small>{new Date(r.updated_at).toLocaleString('ar-EG')}</small></li>)}</ul>:<p>لا توجد مواد متاحة لهذا الحساب بعد.</p>}</section>
 </Layout>;
}
