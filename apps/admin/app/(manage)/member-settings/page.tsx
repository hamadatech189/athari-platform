import {requireOwner} from '../../../lib/access';
import {saveMemberSettings} from '../operations/actions';
import Link from 'next/link';
export const dynamic='force-dynamic';
const benefits=[
 ['personal_library','المكتبة الشخصية وحفظ المواد'],
 ['learning_progress','حفظ تقدم القراءة والاستماع'],
 ['course_enrollment','الالتحاق بالدورات ومتابعتها'],
 ['assessments','الاختبارات والنتائج'],
 ['notifications','إشعارات الحساب'],
 ['certificates','شهادات إتمام الدورات']
] as const;
export default async function Page({searchParams}:{searchParams:Promise<Record<string,string|undefined>>}){
 const {c}=await requireOwner();const q=await searchParams;
 const {data,error}=await c.from('site_settings').select('value').eq('key','registration_settings').maybeSingle();
 const v=data?.value&&typeof data.value==='object'?data.value as Record<string,unknown>:{};
 const selected=Array.isArray(v.benefits)?v.benefits.map(String):benefits.map(x=>x[0]);
 return <><div className="m-heading"><div><h1>إعدادات العضويات والتسجيل</h1><p>تحكم في فتح التسجيل ومزايا الحساب التي تظهر للزائر قبل إنشاء حسابه.</p></div><Link href="/operations">تشغيل المنصة</Link></div>
 {q.saved&&<p role="status" className="m-success">تم حفظ إعدادات العضويات.</p>}
 {q.error&&<p role="alert" className="m-error">تعذر حفظ الإعدادات. راجع الحقول ثم حاول مجددًا.</p>}
 {error?<section className="m-card"><p className="m-error">تعذر قراءة إعدادات التسجيل. لم نعرض نموذجًا بقيم افتراضية حتى لا تستبدل إعدادًا موجودًا.</p></section>:
 <form action={saveMemberSettings} className="m-card m-form">
 <h2>حالة التسجيل</h2>
 <label className="m-check"><input type="checkbox" name="enabled" defaultChecked={v.enabled!==false}/> السماح بإنشاء حسابات جديدة</label>
 <label className="m-check"><input type="checkbox" name="allow_social" defaultChecked={v.allow_social!==false}/> السماح بالتسجيل عبر مزودي الدخول الاجتماعي</label>
 <label className="m-check"><input type="checkbox" name="allow_google" defaultChecked={v.allow_google!==false}/> السماح باستخدام Google المفعّل في Auth</label><label className="m-check"><input type="checkbox" name="allow_facebook" defaultChecked={v.allow_facebook!==false}/> السماح باستخدام Facebook المفعّل في Auth</label><label>الحد الأدنى لطول كلمة المرور<input name="password_min_length" type="number" min={12} max={24} defaultValue={typeof v.password_min_length==='number'?v.password_min_length:12}/></label><label>مدة تذكر الجهاز بالأيام<input name="remember_days" type="number" min={1} max={30} defaultValue={typeof v.remember_days==='number'?v.remember_days:30}/></label><p className="m-help">تعطيل التسجيل يمنع الحسابات الجديدة عبر البريد أو مزود التسجيل الاجتماعي. لا يؤثر على دخول الأعضاء الحاليين.</p>
 <h2>رسالة دعوة الطالب</h2>
 <label>عنوان الدعوة<input name="welcome_title" maxLength={120} defaultValue={typeof v.welcome_title==='string'?v.welcome_title:'اجعل رحلتك العلمية أكثر تنظيمًا'}/></label>
 <label>نص الدعوة<textarea name="welcome_message" maxLength={500} defaultValue={typeof v.welcome_message==='string'?v.welcome_message:'أنشئ حسابًا مجانيًا لتحفظ المواد وتتابع تقدمك وتعود إلى ما يهمك بسهولة.'}/></label>
 <h2>المزايا التي تظهر للزائر</h2>
 <div className="m-grid">{benefits.map(([key,label])=><label className="m-check" key={key}><input type="checkbox" name="benefits" value={key} defaultChecked={selected.includes(key)}/>{label}</label>)}</div>
 <button type="submit">حفظ إعدادات العضويات</button>
 </form>}
 </>;
}
