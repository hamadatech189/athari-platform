import {requireOwner} from '../../lib/access';
import {saveGeoRegions} from './actions';
export const dynamic='force-dynamic';
export default async function Page({searchParams}:{searchParams:Promise<{saved?:string;error?:string}>}){
 const {c}=await requireOwner();
 const q=await searchParams;
 const {data,error}=await c.from('site_settings').select('value').eq('key','geo_regions').maybeSingle();
 const entries=data?.value&&typeof data.value==='object'&&!Array.isArray(data.value)?Object.entries(data.value as Record<string,unknown>):[];
 return <main className="admin-shell"><section className="panel admin-panel"><h1>إدارة المحافظات والمناطق</h1><p>متاح لمالك المنصة بعد التحقق الثنائي. أدخل اسم الدولة، ثم محافظة أو منطقة في كل سطر. التحديثات المنشورة تظهر في استمارات الطلاب.</p>{q.saved&&<p role="status">تم حفظ المناطق.</p>}{(q.error||error)&&<p role="alert">تعذر الحفظ أو تحميل البيانات. راجع المدخلات والصلاحيات.</p>}<form action={saveGeoRegions} style={{display:'grid',gap:12}}><label>الدولة<input name="country" required minLength={2} maxLength={80}/></label><label>المحافظات والمناطق (سطر لكل منطقة)<textarea name="regions" required rows={12}/></label><button type="submit">حفظ قائمة المناطق</button></form><h2>القوائم الإضافية المنشورة</h2>{entries.length?entries.map(([country,regions])=><section key={country}><h3>{country}</h3><p>{Array.isArray(regions)?regions.join('، '):'قيمة غير صالحة'}</p></section>):<p>لا توجد قوائم إضافية محفوظة. القوائم الأساسية متاحة.</p>}</section></main>;
}
