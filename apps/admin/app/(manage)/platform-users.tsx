import Link from 'next/link';
import {requirePermission,can} from '../../lib/access';
import {assignAdminRole} from './actions';
import {setStudentStatus} from './course-students/actions';

type Account={id:string;email:string;display_name:string|null;role_name:string|null;role_slug:string|null;role_id:string|null;active:boolean|null;account_suspended:boolean;confirmed:boolean;last_sign_in_at:string|null;created_at:string};
type Role={id:string;slug:string;name:string;active:boolean;assignable:boolean};
type Params=Record<string,string|string[]|undefined>;
const scalar=(s:string|string[]|undefined)=>typeof s==='string'?s:'';
const uuid=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
export async function PlatformUsers({sp}:{sp:Params}){
 const identity=await requirePermission('users.view');
 const {c,role}=identity;
 const q=scalar(sp.q).trim().slice(0,120);
 const page=Math.max(1,Math.min(10000,parseInt(scalar(sp.page)||'1',10)||1));
 const pageSize=40, selectedId=scalar(sp.student);
 const [directory,detail,rolesResult]=await Promise.all([
  c.rpc('admin_user_directory',{p_query:q,p_page:page,p_size:pageSize,p_user:null}),
  uuid.test(selectedId)?c.rpc('admin_user_directory',{p_query:'',p_page:1,p_size:1,p_user:selectedId}):null,
  role==='OWNER'&&uuid.test(selectedId)?c.rpc('admin_roles_catalog'):null
 ]);
 const rows=(directory.data??[]) as Account[];
 const visible=rows.slice(0,pageSize),next=rows.length>pageSize;
 const selected=(detail?.data as Account[]|undefined)?.[0];
 const roles=((rolesResult?.data??[]) as Role[]).filter(r=>r.assignable&&r.active&&r.slug!=='owner');
 const url=(p:number,id?:string)=>'/users?'+new URLSearchParams({page:String(p),...(q?{q}:{}),...(id?{student:id}:{})}).toString();
 const status=(a:Account)=>a.account_suspended?'موقوف':a.active===false?'صلاحية الإدارة موقوفة':!a.confirmed?'لم يؤكّد البريد':'نشط';
 return <div>
  <h1>المستخدمون والحسابات</h1>
  <p className="m-muted">ابحث عن أي حساب مسجل، وراجع حالة الدخول والدور والصلاحيات الممنوحة.</p>
  {directory.error&&<p role="alert" className="m-error">تعذر تحميل الحسابات. تحقق من اتصال قاعدة البيانات وتطبيق تحديث الأمان المعتمد.</p>}
  <section className="m-card"><h2>البحث عن حساب</h2>
   <form action="/users" method="get" className="m-actions">
    <input name="q" defaultValue={q} maxLength={120} placeholder="الاسم أو البريد الإلكتروني" aria-label="الاسم أو البريد الإلكتروني"/>
    <button type="submit">بحث</button>{q&&<Link href="/users">إلغاء البحث</Link>}
   </form>
  </section>
  {uuid.test(selectedId)&&!selected&&<section className="m-card"><p role="alert">{detail?.error?'تعذر تحميل الحساب المحدد.':'الحساب المحدد غير موجود.'}</p></section>}
  {selected&&<section className="m-card edition-user-summary"><div className="m-actions"><h2>{selected.display_name||'بدون اسم'}</h2><Link href={url(page)}>إغلاق التفاصيل</Link></div>
   <p dir="ltr">{selected.email}</p><p>الدور: {selected.role_name||'عضو'} · الحالة: {status(selected)}</p>
   <p>آخر دخول: {selected.last_sign_in_at?new Date(selected.last_sign_in_at).toLocaleString('ar-EG'):'لم يسجل دخولًا بعد'}</p>
   {selected.role_slug==='owner'?<p>حساب المالك محمي من تغيير الدور أو الإيقاف.</p>:<>
   {role==='OWNER'&&rolesResult?.error&&<p role="alert" className="m-error">تعذر تحميل الأدوار الإدارية.</p>}
   {role==='OWNER'&&!selected.account_suspended&&selected.confirmed&&roles.length>0&&<form action={assignAdminRole} className="m-form edition-role-form"><input type="hidden" name="user_id" value={selected.id}/>
    <label>الدور الإداري<select name="role_id" required defaultValue={selected.role_id??''}><option value="" disabled>اختر الدور</option>{roles.map(r=><option key={r.id} value={r.id}>{r.name}</option>)}</select></label>
    <label>حالة الوصول<select name="active" defaultValue={selected.active===false?'false':'true'}><option value="true">تفعيل الصلاحية</option><option value="false" disabled={!selected.role_id}>إيقاف الصلاحية</option></select></label>
    <button type="submit">حفظ الدور والحالة</button>
   </form>}
   {role==='OWNER'&&selected.role_id&&<Link href={'/administrators?staff='+selected.id}>تخصيص صلاحيات المشرف الفردية</Link>}
   {can(identity,'users.manage')&&!selected.role_id&&<form className="m-form" action={setStudentStatus}>
    <input type="hidden" name="user_id" value={selected.id}/><input type="hidden" name="status" value={selected.account_suspended?'active':'suspended'}/>
    <label><span><input type="checkbox" name="confirm" required/> تأكيد تغيير حالة دخول هذا العضو</span></label><button type="submit">{selected.account_suspended?'إعادة تفعيل الحساب':'إيقاف الحساب'}</button>
   </form>}
   <Link href={'/course-students/'+selected.id}>فتح الملف التعليمي</Link></>}
  </section>}
  <section className="m-card m-table" tabIndex={0} role="region" aria-label="جدول المستخدمين">
   <h2>قائمة المستخدمين</h2>
   {!directory.error&&<p>صفحة {page.toLocaleString('ar-EG')} · {visible.length.toLocaleString('ar-EG')} حسابًا معروضًا</p>}
   <table data-mobile-cards="true" role="table"><thead role="rowgroup"><tr role="row"><th scope="col" role="columnheader">الاسم</th><th scope="col" role="columnheader">البريد الإلكتروني</th><th scope="col" role="columnheader">نوع الحساب</th><th scope="col" role="columnheader">الحالة</th><th scope="col" role="columnheader">تاريخ التسجيل</th><th scope="col" role="columnheader">التفاصيل</th></tr></thead>
   <tbody role="rowgroup">{visible.map(u=><tr role="row" key={u.id}>
    <td data-label="الاسم" role="cell">{u.display_name||'بدون اسم'}</td><td data-label="البريد الإلكتروني" role="cell" dir="ltr">{u.email}</td><td data-label="نوع الحساب" role="cell">{u.role_name||'عضو'}</td><td data-label="الحالة" role="cell">{status(u)}</td>
    <td data-label="تاريخ التسجيل" role="cell">{new Date(u.created_at).toLocaleDateString('ar-EG')}</td><td data-label="التفاصيل" role="cell"><Link href={url(page,u.id)}>عرض وإدارة</Link></td>
   </tr>)}</tbody></table>
   {!visible.length&&!directory.error&&<p>لا توجد حسابات مطابقة.</p>}
   <nav className="m-actions" aria-label="صفحات الحسابات">{page>1&&<Link href={url(page-1)}>السابق</Link>}{next&&page<10000&&<Link href={url(page+1)}>التالي</Link>}</nav>
  </section>
 </div>;
}
