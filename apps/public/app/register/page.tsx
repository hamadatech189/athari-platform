import {GeoFields} from './geo-fields'; import {ISLAMIC_COUNTRIES} from '../../lib/islamic-countries';
import {noIndex} from '../../lib/seo';
export const metadata=noIndex;
import Link from 'next/link';
import { AuthFrame } from '../auth-frame';
import { register, oauth } from '../auth-actions';
import { PasswordField } from '../password-field';
import {archive} from '../../lib/archive';
import {authProviderSettings} from '../../lib/auth-provider-settings';

function GoogleIcon() {
  return (
    <svg width="20" height="20" viewBox="0 0 48 48" aria-hidden="true">
      <path fill="#FFC107" d="M43.6 20.5H42V20H24v8h11.3C33.7 32.7 29.3 36 24 36c-6.6 0-12-5.4-12-12s5.4-12 12-12c3.1 0 5.9 1.2 8 3.1l5.7-5.7C34 6.1 29.3 4 24 4 12.9 4 4 12.9 4 24s8.9 20 20 20 20-8.9 20-20c0-1.3-.1-2.4-.4-3.5z" />
      <path fill="#FF3D00" d="m6.3 14.7 6.6 4.8C14.7 15.1 19 12 24 12c3.1 0 5.9 1.2 8 3.1l5.7-5.7C34 6.1 29.3 4 24 4c-7.7 0-14.4 4.3-17.7 10.7z" />
      <path fill="#4CAF50" d="M24 44c5.2 0 9.9-2 13.4-5.2l-6.2-5.2C29.2 35.1 26.7 36 24 36c-5.3 0-9.7-3.3-11.3-8l-6.5 5C9.5 39.6 16.2 44 24 44z" />
      <path fill="#1976D2" d="M43.6 20.5H42V20H24v8h11.3c-.8 2.2-2.2 4.1-4.1 5.6l6.2 5.2C37 39.2 44 34 44 24c0-1.3-.1-2.4-.4-3.5z" />
    </svg>
  );
}

export default async function Page({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | undefined>>;
}) {
  const q = await searchParams;
  const db=await archive();
  const {data:registration,error:settingsError}=await db.from('site_settings').select('value').eq('key','registration_settings').eq('is_public',true).maybeSingle();
  const settings=registration?.value&&typeof registration.value==='object'?registration.value as Record<string,unknown>:{};
  const enabled=!settingsError&&settings.enabled!==false;
  const allowSocial=settings.allow_social!==false;
  const providers=await authProviderSettings();
  const minimum=Math.max(12,Math.min(24,Number(settings.password_min_length)||12));
  const benefits=(Array.isArray(settings.benefits)?settings.benefits.map(String):['personal_library','learning_progress','notifications']).filter(x=>['personal_library','learning_progress','notifications'].includes(x));
  const benefitLabels:Record<string,string>={personal_library:'مكتبتك العلمية الخاصة',learning_progress:'حفظ تقدمك والعودة من حيث توقفت',course_enrollment:'متابعة الدورات التعليمية',assessments:'الاختبارات والنتائج',notifications:'إشعارات حسابك',certificates:'شهادات إتمام الدورات'};
  const title=typeof settings.welcome_title==='string'?settings.welcome_title:'اجعل رحلتك العلمية أكثر تنظيمًا';
  const message=typeof settings.welcome_message==='string'?settings.welcome_message:'أنشئ حسابًا مجانيًا لتحفظ المواد وتتابع تقدمك وتعود إلى ما يهمك بسهولة.';
  return (
    <AuthFrame
      title="إنشاء حساب جديد"
      subtitle="أنشئ حسابًا لحفظ المواد ومتابعة قراءتك واستماعك."
    >
      {!enabled&&<p className="auth-error" role="status">التسجيل الجديد غير متاح حاليًا. يمكنك تسجيل الدخول إذا كان لديك حساب بالفعل.</p>}
      {q.closed&&<p className="auth-error" role="alert">التسجيل مغلق حاليًا من إدارة المنصة.</p>}
      <section className="ath-member-invite"><strong>{title}</strong><p>{message}</p><ul>{benefits.filter(x=>benefitLabels[x]).map(x=><li key={x}>{benefitLabels[x]}</li>)}</ul></section>
      {q.error && (
        <p className="auth-error" role="alert">
          تعذر التسجيل. تأكد من البيانات وتطابق كلمتي المرور، أو حاول لاحقًا.
        </p>
      )}

      <form className="auth-form" action={register}>
        <fieldset disabled={!enabled} className="ath-register-fields">
      <label>الاسم الأول<input name="first_name" autoComplete="given-name" required minLength={2} maxLength={60} /></label><label>اسم الأب<input name="middle_name" autoComplete="additional-name" required minLength={2} maxLength={60} /></label><label>اسم العائلة<input name="last_name" autoComplete="family-name" required minLength={2} maxLength={60} /></label>
              <label>
          رقم الهاتف (مع كود الدولة عند الحاجة)
          <input
            name="phone"
            type="tel"
            autoComplete="tel"
            dir="ltr"
            required
            pattern="[+]?[0-9]{7,15}"
            placeholder="+201000000000"
          />
        </label>
      <GeoFields countries={ISLAMIC_COUNTRIES.map(([code,name])=>({code,name}))} /><label>تاريخ الميلاد<input type="date" name="birth_date" required /></label><label>الجنس<select name="gender" required defaultValue=""><option value="">اختر</option><option value="male">ذكر</option><option value="female">أنثى</option></select></label>
              <label>
          البريد الإلكتروني
          <input name="email" type="email" required autoComplete="email" placeholder="example@domain.com" />
        </label>
        <PasswordField fresh minimum={minimum}/>
        <label>
          تأكيد كلمة المرور
          <input name="confirm_password" type="password" autoComplete="new-password" required minLength={minimum} maxLength={128} />
        </label>
        <label><input type="checkbox" name="consent" required/> أوافق على <Link href="/privacy">سياسة الخصوصية</Link> و<Link href="/terms">شروط الاستخدام</Link>.</label>
        <div className="auth-honeypot" aria-hidden="true"><label>اترك هذا الحقل فارغًا<input name="website" tabIndex={-1} autoComplete="off" defaultValue=""/></label></div>
        <p className="muted">كلمة المرور {minimum} حرفًا على الأقل وتحتوي على حروف وأرقام.</p>
        <button type="submit">إنشاء حساب</button>
        </fieldset>
      </form>

      {enabled&&allowSocial&&(providers.google||providers.facebook)&&<><div className="auth-divider">أو</div>

      <form className="auth-form" action={oauth}>
        <input type="hidden" name="intent" value="register"/>
        <label><input type="checkbox" name="consent" required/> أوافق على <Link href="/privacy">سياسة الخصوصية</Link>.</label>
        {providers.google&&<button type="submit" name="provider" value="google" className="auth-oauth-btn">
          <GoogleIcon />
          <span>المتابعة باستخدام Google</span>
        </button>}
        {providers.facebook&&<button type="submit" name="provider" value="facebook" className="auth-oauth-btn">
          <span>التسجيل باستخدام Facebook</span>
        </button>}
      </form></>}
      {!enabled&&<p className="auth-status">يمكنك تصفح المحتوى العام دون تسجيل.</p>}
      <div className="auth-links">
        <Link href="/login">لدي حساب بالفعل</Link>
      </div>
    </AuthFrame>
  );
}
