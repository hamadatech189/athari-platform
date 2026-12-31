import Link from 'next/link';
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
 return <Layout>
  <header className="edition-admin-intro"><span className="eyebrow">مركز إدارة التراث</span><h1>لوحة المعلومات</h1><p>{role==='OWNER'?'نظرة على إحصائيات المنصة الحالية من قاعدة البيانات.':'إحصائيات الأقسام التي تملك صلاحية إدارتها.'}</p><div className="m-actions">{allowedKinds[0]&&<Link className="m-btn" href={`/content/new?kind=${allowedKinds[0]}`}>إضافة مادة جديدة</Link>}{can(identity,'users.view')&&<Link href="/users">إدارة المستخدمين ←</Link>}</div></header>
  {stateCounts.length>0&&<section className="m-card edition-dashboard-group"><h2>حالات النشر</h2><div className="m-grid">{statesLabels.map((label,i)=><div className="m-stat" key={label}>{label}<strong>{stateCounts[i].toLocaleString('ar-EG')}</strong></div>)}</div></section>}
  {stats.length>0&&<section className="m-card edition-dashboard-group"><h2>مؤشرات الأرشيف والحسابات</h2><div className="m-grid">{stats.map(([label,n])=><div className="m-stat" key={label}>{label}<strong>{n.toLocaleString('ar-EG')}</strong></div>)}</div></section>}
  <EducationOverview identity={identity}/>
  <section className="m-card"><h2>أحدث التعديلات</h2>{recent.length?<ul className="edition-recent-list">{recent.map(r=><li key={r.id}><Link href={`/content/${r.id}`}>{r.title}</Link><small>{new Date(r.updated_at).toLocaleString('ar-EG')}</small></li>)}</ul>:<p>لا توجد مواد متاحة لهذا الحساب بعد.</p>}</section>
 </Layout>;
}
