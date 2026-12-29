import Link from 'next/link';
import {requirePermission} from '../../lib/access';

type Account={
 id:string;email:string;display_name:string|null;role_name:string|null;
 active:boolean|null;last_sign_in_at:string|null;created_at:string
};
type Params=Record<string,string|string[]|undefined>;
const scalar=(s:string|string[]|undefined)=>typeof s==='string'?s:'';

export async function PlatformUsers({sp}:{sp:Params}){
 const {c}=await requirePermission('users.view');
 const {data,error}=await c.rpc('admin_user_accounts');
 const rows=(data??[]) as Account[];
 const q=scalar(sp.q).trim().toLocaleLowerCase('ar').slice(0,120);
 const filtered=q?rows.filter(u=>[u.display_name,u.email,u.id].some(v=>(v??'').toLocaleLowerCase('ar').includes(q))):rows;
 const page=Math.max(1,Math.min(8,parseInt(scalar(sp.page)||'1',10)||1));
 const pageSize=40;
 const visible=filtered.slice((page-1)*pageSize,page*pageSize);
 const pages=Math.max(1,Math.ceil(filtered.length/pageSize));
 const selectedId=scalar(sp.student);
 const selected=rows.find(x=>x.id===selectedId);
 const url=(next:number)=>`/users?page=${next}${q?`&q=${encodeURIComponent(q)}`:''}`;
 return <div>
  <h1>المستخدمون والحسابات</h1>
  <p className="m-muted">عرض أحدث 300 حساب فعلي من خدمة المصادقة، مع الحفاظ على خصوصية بيانات المستخدمين.</p>
  {error&&<p role="alert" className="m-error">تعذر تحميل حسابات المستخدمين. تحقق من الصلاحيات واتصال قاعدة البيانات.</p>}
  <section className="m-card"><h2>البحث عن حساب</h2>
   <form action="/users" method="get" className="m-actions">
    <input name="q" defaultValue={q} maxLength={120} placeholder="الاسم أو البريد الإلكتروني"/>
    <button type="submit">بحث</button>
    {q&&<Link href="/users">إلغاء البحث</Link>}
   </form>
  </section>
  <section className="m-card m-table" tabIndex={0} role="region" aria-label="جدول بيانات الإدارة، قابل للتمرير عند الحاجة">
   <h2>قائمة المستخدمين</h2>
   {!error&&<p>النتائج المعروضة: {filtered.length.toLocaleString('ar-EG')}</p>}
   <table data-mobile-cards="true" role="table"><thead role="rowgroup"><tr role="row"><th scope="col" role="columnheader">الاسم</th><th scope="col" role="columnheader">البريد الإلكتروني</th><th scope="col" role="columnheader">نوع الحساب</th><th scope="col" role="columnheader">تاريخ التسجيل</th><th scope="col" role="columnheader">آخر تسجيل دخول</th><th scope="col" role="columnheader">التفاصيل</th></tr></thead>
   <tbody role="rowgroup">{visible.map(u=><tr role="row" key={u.id}>
    <td data-label="الاسم" role="cell">{u.display_name||'بدون اسم'}</td>
    <td data-label="البريد الإلكتروني" role="cell" dir="ltr">{u.email}</td>
    <td data-label="نوع الحساب" role="cell">{u.role_name||'عضو'}</td>
    <td data-label="تاريخ التسجيل" role="cell">{new Date(u.created_at).toLocaleDateString('ar-EG')}</td>
    <td data-label="آخر تسجيل دخول" role="cell">{u.last_sign_in_at?new Date(u.last_sign_in_at).toLocaleString('ar-EG'):'—'}</td>
    <td data-label="التفاصيل" role="cell"><Link href={`/users?student=${u.id}`}>عرض</Link></td>
   </tr>)}</tbody></table>
   {!visible.length&&!error&&<p>لا توجد حسابات مطابقة.</p>}
   {pages>1&&<div className="m-actions"><span>الصفحة {page} من {pages}</span>
    {page>1&&<Link href={url(page-1)}>السابق</Link>}
    {page<pages&&<Link href={url(page+1)}>التالي</Link>}
   </div>}
  </section>
  {selected&&<section className="m-card"><h2>بيانات الحساب المحدد</h2>
   <p><strong>{selected.display_name||'بدون اسم'}</strong> · <span dir="ltr">{selected.email}</span></p>
   <p>الدور: {selected.role_name||'عضو'} · الحالة: {selected.active===false?'موقوف':'حساب مسجل'}</p>
   <p>آخر دخول: {selected.last_sign_in_at?new Date(selected.last_sign_in_at).toLocaleString('ar-EG'):'لم يسجل دخولًا بعد'}</p>
   <Link href="/users">العودة للقائمة</Link> · <Link href={"/course-students/"+selected.id}>فتح الملف التعليمي</Link>
  </section>}
 </div>;
}
