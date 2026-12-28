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
 const counts=await Promise.all(allowedKinds.map(async k=>{
  let q=c.from('content_items').select('id',{count:'exact',head:true}).eq('kind',k).is('deleted_at',null);
  if(ownOnly)q=q.eq('created_by',user.id);
  const r=await q;checked(r);return [kinds[k],r.count??0] as [string,number];
 }));
 const states=await Promise.all(['Draft','Pending','Published','Archived'].map(async status=>{
  let q=c.from('content_items').select('id',{count:'exact',head:true}).is('deleted_at',null).eq('status',status);
  if(!viewAll&&allowedKinds.length)q=q.in('kind',allowedKinds);
  if(ownOnly)q=q.eq('created_by',user.id);
  const r=await q;checked(r);return r.count??0;
 }));
 const stats:[string,number][]=[...counts,...['المسودات','قيد المراجعة','المنشور','المؤرشف'].map((s,i):[string,number]=>[s,states[i]])];
 if(can(identity,'series.manage')){let sq=c.from('scientific_series').select('id',{count:'exact',head:true}).is('deleted_at',null);if(ownOnly)sq=sq.eq('created_by',user.id);const sr=await sq;checked(sr);stats.unshift(['السلاسل العلمية',sr.count??0]);}
 if(role==='OWNER'){const r=await c.from('profiles').select('id',{count:'exact',head:true});checked(r);stats.push(['المستخدمون المسجلون',r.count??0]);}
 let recentQuery=c.from('content_items').select('id,title,status,updated_at,kind').is('deleted_at',null).order('updated_at',{ascending:false}).limit(10);
 if(!viewAll&&allowedKinds.length)recentQuery=recentQuery.in('kind',allowedKinds);
 if(ownOnly)recentQuery=recentQuery.eq('created_by',user.id);
 const recent=checked(await recentQuery)??[];
 return <Layout><h1>لوحة المعلومات</h1><p>{role==='OWNER'?'إحصائيات المنصة من قاعدة البيانات':'إحصائيات الأقسام التي تملك صلاحية إدارتها'}</p><div className="m-grid">{stats.map(([label,n])=><div className="m-stat" key={label}>{label}<strong>{n.toLocaleString('ar-EG')}</strong></div>)}</div><EducationOverview identity={identity}/><section className="m-card"><h2>أحدث التعديلات</h2>{recent.length?recent.map(r=><p key={r.id}><Link href={`/content/${r.id}`}>{r.title}</Link> — {new Date(r.updated_at).toLocaleString('ar-EG')}</p>):<p>لا توجد مواد متاحة لهذا الحساب بعد.</p>}{allowedKinds[0]&&<Link className="m-btn" href={`/content/new?kind=${allowedKinds[0]}`}>إضافة مادة جديدة</Link>}</section></Layout>;
}
