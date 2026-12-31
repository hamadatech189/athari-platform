"use client";
import {useActionState} from 'react';
import {enroll,verify} from '../auth-actions';

export function Enroll(){
 const [state,action,pending]=useActionState(enroll,{id:'',secret:'',qrCode:'',error:''});
 return <>
  <form className="auth-form" action={action}>
   <button type="submit" disabled={pending||!!state.id}>{pending?'جارٍ إعداد المصادقة…':'إعداد تطبيق المصادقة'}</button>
  </form>
  {state.error&&<p role="alert">{state.error}</p>}
  {state.id&&<section className="admin-mfa-enrollment" aria-label="ربط تطبيق المصادقة">
   <h2>ربط تطبيق المصادقة</h2>
   {state.qrCode&&<>
    <p>افتح Google Authenticator أو Microsoft Authenticator، اختر مسح رمز QR ثم امسح الرمز التالي.</p>
    {/* The image is the provider's local data URI, never sent to a third-party image service. */}
    {/* eslint-disable-next-line @next/next/no-img-element */}
    <img className="admin-mfa-qr" src={state.qrCode} alt="رمز QR لربط Athari Admin" width={216} height={216}/>
   </>}
   <p>يمكنك أيضًا إضافة حساب يدويًا باسم Athari Admin، واختيار المفتاح الزمني (TOTP):</p>
   <p className="auth-secret" aria-label="مفتاح الربط اليدوي">{state.secret}</p>
   <p className="admin-mfa-warning">لا تشارك رمز QR أو مفتاح الربط أو رمز التحقق مع أي شخص.</p>
   <form className="auth-form" action={verify}>
    <input type="hidden" name="factorId" value={state.id}/>
    <label>رمز التطبيق من 6 أرقام<input name="code" inputMode="numeric" pattern="[0-9]{6}" required autoComplete="one-time-code"/></label>
    <button type="submit">تأكيد التحقق</button>
   </form>
  </section>}
 </>;
}
