import {requirePermission} from '../../../lib/access';
import {sendPushBroadcast} from '../module-actions';
import {PushBroadcastForm} from './push-broadcast-form';
export const dynamic='force-dynamic';
export default async function PushBroadcast({searchParams}:{searchParams:Promise<Record<string,string|undefined>>}){
 const {c}=await requirePermission('notifications.manage');const q=await searchParams;
 const {count,error}=await c.from('push_subscriptions').select('id',{count:'exact',head:true});
 return <>
  <div className="m-page-heading"><div><span className="m-page-kicker">التواصل والنشر</span><h1>إشعارات المتصفح</h1><p>أرسل تنبيهًا فوريًا إلى الأجهزة التي منحت إذن استقبال الإشعارات.</p></div><span className="m-push-count">{(count??0).toLocaleString('ar-EG')}<small>جهاز مشترك</small></span></div>
  {q.sent!==undefined&&<p className="m-ok" role="status">تم الإرسال إلى {q.sent} جهاز. اشتراكات منتهية: {q.expired??0}. إخفاقات: {q.failed??0}.</p>}
  {q.config==='missing'&&<p role="alert" className="m-error">مفاتيح VAPID غير مضبوطة في بيئة الخادم.</p>}
  {q.error&&<p role="alert" className="m-error">تعذر إرسال الإشعارات. تحقق من إعدادات الخدمة.</p>}
  {error?<p role="alert" className="m-error">تعذر قراءة عدد الأجهزة المشتركة.</p>:<>
   <section className="m-card m-push-info">
    <div className="m-push-info-icon" aria-hidden="true">♧</div>
    <div><strong>الإرسال باشتراك اختياري</strong><p>هذا العدد يمثل اشتراكات المتصفح، وليس عدد كل حسابات الطلاب. المستخدم الذي لم يسمح بالإشعارات لن يصله تنبيه متصفح، ويمكنه متابعة إشعاراته داخل حسابه.</p></div>
   </section>
   <section className="m-card"><PushBroadcastForm action={sendPushBroadcast} disabled={!count}/></section>
  </>}
 </>;
}
