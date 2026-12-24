'use client';

import {useState} from 'react';

type Action=(formData:FormData)=>void|Promise<void>;

export function PushBroadcastForm({action,disabled=false}:{action:Action;disabled?:boolean}){
 const [title,setTitle]=useState('');
 const [body,setBody]=useState('');
 const [href,setHref]=useState('/notifications');
 const validHref=href.startsWith('/')&&!href.startsWith('//');
 return <div className="m-push-composer">
  <div className="m-push-composer-heading"><span className="m-page-kicker">رسالة فورية</span><h2>إنشاء إشعار جديد</h2><p>اكتب رسالة مختصرة وراجع شكلها قبل إرسالها.</p></div>
  <div className="m-push-composer-grid">
   <form action={action} className="m-form m-push-form">
    <label>عنوان الإشعار<input name="title" value={title} onChange={e=>setTitle(e.target.value)} maxLength={120} required placeholder="مثال: درس جديد متاح الآن"/></label>
    <div className="m-character-count">{title.length} / 120</div>
    <label>نص الإشعار<textarea name="body" value={body} onChange={e=>setBody(e.target.value)} maxLength={500} rows={5} placeholder="اكتب تفاصيل التنبيه..."/></label>
    <div className="m-character-count">{body.length} / 500</div>
    <label>الرابط الداخلي<input name="href" value={href} onChange={e=>setHref(e.target.value)} maxLength={500} required placeholder="/notifications"/></label>
    {!validHref&&<p className="m-error" role="alert">استخدم رابطًا داخليًا يبدأ بشرطة واحدة مثل /library.</p>}
    <div className="m-push-consent-note"><strong>مهم قبل الإرسال</strong><p>سيصل الإشعار فقط للأجهزة التي وافق أصحابها على إشعارات المتصفح. لا يتم إجبار أي زائر على الاشتراك.</p></div>
    <button type="submit" disabled={disabled||!validHref||!title.trim()}>إرسال الإشعار إلى الأجهزة المشتركة</button>
   </form>
   <aside className="m-push-preview" aria-live="polite">
    <span className="m-page-kicker">معاينة تقريبية</span>
    <div className="m-push-preview-device">
     <div className="m-push-preview-top"><span>◉</span><span>إشعار من منصة أثري</span><small>الآن</small></div>
     <div className="m-push-preview-content"><strong>{title.trim()||'عنوان الإشعار سيظهر هنا'}</strong><p>{body.trim()||'سيظهر نص الرسالة هنا لمعاينة شكل التنبيه.'}</p><small>{href}</small></div>
    </div>
    <p>قد يختلف شكل التنبيه النهائي قليلًا حسب المتصفح ونظام التشغيل.</p>
   </aside>
  </div>
 </div>;
}
