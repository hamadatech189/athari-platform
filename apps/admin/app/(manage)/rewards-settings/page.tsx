import {requireOwner} from '../../../lib/access';
import {saveRewardsSettings} from '../operations/actions';
import Link from 'next/link';
export const dynamic='force-dynamic';
export default async function Page({searchParams}:{searchParams:Promise<Record<string,string|undefined>>}){
 const {c}=await requireOwner();const q=await searchParams;
 const {data,error}=await c.from('site_settings').select('value').eq('key','rewards_settings').maybeSingle();
 const v=data?.value&&typeof data.value==='object'?data.value as Record<string,unknown>:{};
 return <><div className="m-heading"><div><h1>التحفيز والتحديات</h1><p>إعداد أهداف أسبوعية مرنة تظهر للطالب بناءً على نشاطه الفعلي.</p></div><Link href="/operations">تشغيل المنصة</Link></div>
 {q.saved&&<p role="status" className="m-success">تم حفظ إعدادات التحفيز.</p>}
 {q.error&&<p role="alert" className="m-error">تعذر الحفظ. تحقق من القيم ثم أعد المحاولة.</p>}
 {error?<section className="m-card"><p className="m-error">تعذر قراءة إعدادات التحفيز.</p></section>:
 <form action={saveRewardsSettings} className="m-card m-form">
 <label className="m-check"><input type="checkbox" name="enabled" defaultChecked={v.enabled!==false}/> تفعيل صفحة التحفيز والتحديات</label>
 <label className="m-check"><input type="checkbox" name="show_progress" defaultChecked={v.show_progress!==false}/> إظهار نسب التقدم للطلاب</label>
 <label>هدف الدروس الأسبوعي<input type="number" name="weekly_lessons" min="1" max="50" defaultValue={typeof v.weekly_lessons==='number'?v.weekly_lessons:3}/></label>
 <label>هدف الاختبارات الأسبوعي<input type="number" name="weekly_assessments" min="1" max="30" defaultValue={typeof v.weekly_assessments==='number'?v.weekly_assessments:2}/></label>
 <label>هدف المواد المحفوظة الأسبوعي<input type="number" name="weekly_library" min="1" max="30" defaultValue={typeof v.weekly_library==='number'?v.weekly_library:2}/></label>
 <label>رسالة تشجيعية<textarea name="welcome_message" maxLength={300} defaultValue={typeof v.welcome_message==='string'?v.welcome_message:'خطوات صغيرة مستمرة تصنع أثرًا كبيرًا.'}/></label>
 <p className="m-help">هذه الأهداف للمتابعة والتشجيع فقط. لا تمنح نقاطًا أو مكافآت مالية، ولا تغيّر نتائج الاختبارات أو صلاحيات الحسابات.</p>
 <button type="submit">حفظ إعدادات التحفيز</button>
 </form>}</>;
}
