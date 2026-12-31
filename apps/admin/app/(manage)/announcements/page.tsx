import {requirePermission} from '../../../lib/access';
import {cairoInput,cairoDisplay} from '@athari/shared/cairo-time';
import {saveAnnouncement,archiveAnnouncement} from '../module-actions';
export const dynamic='force-dynamic';

type Announcement={
 id:string;title:string;body:string;target_url:string;background_color:string;text_color:string;
 is_active:boolean;display_order:number;starts_at:string|null;ends_at:string|null;announcement_type:string;dismissible:boolean;archived_at:string|null;created_at:string;updated_at:string;created_by:string|null;
};
const localDate=(value:string|null)=>value?cairoInput(value):'';
async function loadAnnouncements(c:Awaited<ReturnType<typeof requirePermission>>['c']){const {data,error}=await c.from('announcements').select('*').order('display_order').order('created_at',{ascending:false}).limit(100);return {data,error,now:Date.now()};}

export default async function Announcements({searchParams}:{searchParams:Promise<Record<string,string|undefined>>}){
 const {c}=await requirePermission('announcements.manage');
 const q=await searchParams;
 const {data,error,now}=await loadAnnouncements(c);
 const rows=(data??[]) as Announcement[];
 const activeCount=rows.filter(a=>a.is_active&&!a.archived_at&&(!a.starts_at||new Date(a.starts_at).getTime()<=now)&&(!a.ends_at||new Date(a.ends_at).getTime()>now)).length;
 const scheduledCount=rows.filter(a=>a.is_active&&!a.archived_at&&!!a.starts_at&&new Date(a.starts_at).getTime()>now).length;
 const endedCount=rows.filter(a=>!!a.ends_at&&new Date(a.ends_at).getTime()<=now).length;
 return <>
  <div className="m-page-heading"><div><span className="m-page-kicker">التواصل والنشر</span><h1>إعلانات ورسائل المنصة</h1><p>تحكّم في الشريط الإعلاني المتحرك أعلى الموقع، وحدّد موعد ظهور الرسائل وألوانها وترتيبها، مع خيار إرسال تنبيه للمتصفحات المشتركة.</p></div><a className="m-btn" href="#new-announcement">＋ إنشاء إعلان</a></div>
  {q.saved&&<p className="m-ok" role="status">تم حفظ الإعلان.</p>}
  {q.error&&<p role="alert" className="m-error">تعذر حفظ الإعلان. راجع البيانات وحاول مرة أخرى.</p>}
  {q.push_sent!==undefined&&<p className="m-ok" role="status">تم إرسال الإشعار إلى {q.push_sent} جهاز. اشتراكات منتهية: {q.push_expired??0}. إخفاقات: {q.push_failed??0}.</p>}
  {q.push_error&&<p role="alert" className="m-error">تم حفظ الإعلان، لكن تعذر إرسال إشعار المتصفح. راجع إعدادات VAPID وحالة خدمة الإشعارات.</p>}
  {error&&<p role="alert" className="m-error">تعذر تحميل الإعلانات.</p>}
  <section className="m-announcement-metrics" aria-label="ملخص الحملات">
   <div className="m-card"><strong>{rows.length}</strong><span>إجمالي الرسائل</span></div>
   <div className="m-card"><strong>{activeCount}</strong><span>نشطة الآن</span></div>
   <div className="m-card"><strong>{scheduledCount}</strong><span>مجدولة</span></div>
   <div className="m-card"><strong>{endedCount}</strong><span>انتهت</span></div>
  </section>
  <section className="m-card m-announcement-intro">
   <div className="m-announcement-icon" aria-hidden="true">✦</div>
   <div><strong>كيف يصل الإعلان للزوار؟</strong><p>الإعلان يظهر في الشريط أعلى صفحات الموقع وفق ترتيب العرض وفترة التفعيل، مع إمكانية الإيقاف والتنقل بين الرسائل. خيار إرسال إشعار المتصفح يرسل تنبيهًا فوريًا للأجهزة التي وافق أصحابها مسبقًا على استقبال الإشعارات، وليس لكل الحسابات المسجلة تلقائيًا.</p></div>
  </section>
  <section className="m-card" id="new-announcement">
   <div className="m-section-heading"><div><span className="m-page-kicker">رسالة جديدة</span><h2>إنشاء رسالة جديدة</h2></div><span className="m-section-number">01</span></div>
   <form action={saveAnnouncement} className="m-form m-announcement-form">
    <label>نوع الإعلان<select name="announcement_type"><option value="general">عام</option><option value="course">دورة</option><option value="exam">اختبار</option><option value="urgent">عاجل</option><option value="maintenance">صيانة</option></select></label><label><input type="checkbox" name="dismissible" defaultChecked/> السماح للزائر بالإخفاء</label><label>عنوان الإعلان<input name="title" required maxLength={180} placeholder="عنوان واضح ومختصر"/></label>
    <label>محتوى الرسالة<textarea name="body" maxLength={500} rows={4} placeholder="اكتب تفاصيل الإعلان هنا..."/></label>
    <label>الرابط عند الضغط<input name="target_url" defaultValue="/" required placeholder="/library"/></label>
    <div className="m-grid">
     <label>لون خلفية الشريط<input type="color" name="background_color" defaultValue="#10283d"/></label>
     <label>لون النص<input type="color" name="text_color" defaultValue="#fffaf0"/></label>
     <label>ترتيب العرض<input type="number" name="display_order" defaultValue="0" min="-10000" max="10000"/></label>
    </div>
    <div className="m-grid">
     <label>بداية الظهور (القاهرة)<input type="datetime-local" name="starts_at"/></label>
     <label>نهاية الظهور (القاهرة)<input type="datetime-local" name="ends_at"/></label>
    </div>
    <div className="m-announcement-options">
     <label className="m-check-row"><input type="checkbox" name="is_active" defaultChecked/> تفعيل الإعلان على الموقع</label>
     <label className="m-check-row m-check-push"><input type="checkbox" name="send_push"/> إرسال إشعار متصفح فوري مع حفظ الإعلان</label>
    </div>
    <p className="m-muted">لا يمكن إرسال إشعار المتصفح إلا إذا كان الإعلان مفعّلًا. الإرسال يصل للأجهزة التي منحت إذن الإشعارات فقط.</p>
    <button type="submit">حفظ الإعلان والإعدادات</button>
   </form>
  </section>
  <section className="m-announcement-list">
   <div className="m-section-heading"><div><span className="m-page-kicker">إدارة الرسائل</span><h2>الإعلانات الحالية والسابقة</h2></div><span className="m-muted">{(data??[]).length} إعلان</span></div>
   {(data??[]).map((a:Announcement)=><details className="m-card m-announcement-item" key={a.id}>
    <summary><span className="m-announcement-summary-mark" aria-hidden="true">✦</span><span className="m-announcement-summary-title"><strong>{a.title}</strong><small>{a.is_active?'مفعّل':'متوقف'} · ترتيب العرض {a.display_order}</small></span><span className={`m-announcement-status ${a.is_active?'is-active':'is-paused'}`}>{a.is_active?'نشط':'متوقف'}</span></summary>
    <div className="m-announcement-existing-preview heritage-announcement-preview" style={{background:a.background_color,color:a.text_color}}>
     <span>رسالة من إدارة المنصة</span><strong>{a.title}</strong>{a.body&&<p>{a.body}</p>}
    </div>
    <p className="m-muted">أُنشئ {cairoDisplay(a.created_at)} · آخر تحديث {cairoDisplay(a.updated_at)} · المنشئ {a.created_by??'غير محدد'}</p>{a.archived_at?<p>مؤرشف</p>:<><form action={saveAnnouncement} className="m-form m-announcement-form">
     <input type="hidden" name="id" value={a.id}/>
     <label>نوع الإعلان<select name="announcement_type" defaultValue={a.announcement_type}><option value="general">عام</option><option value="course">دورة</option><option value="exam">اختبار</option><option value="urgent">عاجل</option><option value="maintenance">صيانة</option></select></label><label><input type="checkbox" name="dismissible" defaultChecked={a.dismissible}/> السماح للزائر بالإخفاء</label><label>العنوان<input name="title" defaultValue={a.title} required maxLength={180}/></label>
     <label>المحتوى<textarea name="body" defaultValue={a.body} maxLength={500} rows={4}/></label>
     <label>الرابط<input name="target_url" defaultValue={a.target_url} required/></label>
     <div className="m-grid">
      <label>لون الخلفية<input type="color" name="background_color" defaultValue={a.background_color}/></label>
      <label>لون النص<input type="color" name="text_color" defaultValue={a.text_color}/></label>
      <label>الترتيب<input type="number" name="display_order" defaultValue={a.display_order} min="-10000" max="10000"/></label>
     </div>
     <div className="m-grid">
      <label>بداية الظهور (القاهرة)<input type="datetime-local" name="starts_at" defaultValue={localDate(a.starts_at)}/></label>
      <label>نهاية الظهور (القاهرة)<input type="datetime-local" name="ends_at" defaultValue={localDate(a.ends_at)}/></label>
     </div>
     <div className="m-announcement-options">
      <label className="m-check-row"><input type="checkbox" name="is_active" defaultChecked={a.is_active}/> تفعيل الإعلان</label>
      <label className="m-check-row m-check-push"><input type="checkbox" name="send_push"/> إعادة إرسال إشعار المتصفح بهذا الإعلان</label>
     </div>
     <p className="m-muted">إعادة إرسال الإشعار اختيارية ولا تحدث عند مجرد تعديل الإعلان.</p>
     <button type="submit">حفظ التعديلات</button>
    </form><form action={archiveAnnouncement}><input type="hidden" name="id" value={a.id}/><button>إيقاف وأرشفة الإعلان</button></form></>}
   </details>)}
   {!(data??[]).length&&!error&&<p className="m-card">لا توجد إعلانات حتى الآن.</p>}
  </section>
 </>;
}
