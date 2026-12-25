import {requireOwner} from '../../lib/access';
import {saveUserPermissionOverride} from './staff-permission-actions';
import Link from 'next/link';

type CatalogItem={permission_key:string;label:string;group_name:string};
type Override={permission_key:string;enabled:boolean};

const reserved=new Set(['admins.manage','roles.manage','settings.manage','operations.manage']);

export async function StaffPermissionEditor({
 userId,name,basePermissions
}:{userId:string;name:string;basePermissions:string[]}){
 const {c}=await requireOwner();
 const [catalogResult,overridesResult]=await Promise.all([
  c.rpc('admin_permission_catalog'),
  c.from('admin_user_permission_overrides').select('permission_key,enabled').eq('user_id',userId)
 ]);
 if(catalogResult.error||overridesResult.error)return <section className="m-card">
  <h2>الصلاحيات الفردية</h2><p role="alert">تعذر تحميل الصلاحيات. تحقق من ترحيل قاعدة البيانات.</p>
 </section>;
 const catalog=((catalogResult.data??[]) as CatalogItem[]).filter(p=>!reserved.has(p.permission_key));
 const overrides=new Map(((overridesResult.data??[]) as Override[]).map(x=>[x.permission_key,x.enabled]));
 const groups=[...new Set(catalog.map(x=>x.group_name))];
 return <section className="m-card" aria-label="تخصيص صلاحيات المشرف">
  <div className="m-actions"><h2>الصلاحيات الفردية: {name}</h2><Link href="/administrators">إغلاق</Link></div>
  <p className="m-muted">يمكنك منح الصلاحية أو منعها لهذا المشرف وحده، أو العودة إلى صلاحيات دوره. لا يمكن تعديل صلاحيات المالك أو منح صلاحيات إدارة النظام المحجوزة له.</p>
  {groups.map(group=><div key={group} className="m-card">
   <h3>{group}</h3>
   <div className="m-grid">
    {catalog.filter(p=>p.group_name===group).map(p=><form action={saveUserPermissionOverride} key={p.permission_key} className="m-form m-card">
     <strong>{p.label}</strong>
     <small dir="ltr" className="m-muted">{p.permission_key}</small>
     <small>{basePermissions.includes(p.permission_key)?'متاحة في الدور':'غير متاحة في الدور'}</small>
     <input type="hidden" name="user_id" value={userId}/>
     <input type="hidden" name="permission_key" value={p.permission_key}/>
     <label>تخصيص الصلاحية
      <select name="mode" defaultValue={!overrides.has(p.permission_key)?'inherit':overrides.get(p.permission_key)?'allow':'deny'}>
       <option value="inherit">حسب الدور</option>
       <option value="allow">سماح خاص</option>
       <option value="deny">منع خاص</option>
      </select>
     </label>
     <button type="submit">حفظ الصلاحية</button>
    </form>)}
   </div>
  </div>)}
 </section>;
}
