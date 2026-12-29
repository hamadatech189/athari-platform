import {noIndex} from '../../lib/seo';
export const metadata=noIndex;
import Link from 'next/link';
import { AuthFrame } from '../auth-frame';
import { login, oauth, resendConfirmation } from '../auth-actions';
import { PasswordField } from '../password-field';
import { AuthSubmitButton } from '../auth-submit';
import {safeReturnPath} from '../../lib/return-path.mjs';
import {authProviderSettings} from '../../lib/auth-provider-settings';
import {archive} from '../../lib/archive';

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
  const next = safeReturnPath(q.next);
  const providers=await authProviderSettings();
  const settings=await (await archive()).from('site_settings').select('value').eq('key','registration_settings').eq('is_public',true).maybeSingle();const days=Math.max(1,Math.min(30,Number(settings.data?.value?.remember_days)||30));
  return (
    <AuthFrame
      title="تسجيل الدخول"
      subtitle="ادخل بريدك الإلكتروني وكلمة المرور."
    >
      {q.oauth_error && (
        <p className="auth-error" role="alert">
          تعذر تسجيل الدخول بهذه الطريقة. حاول مرة أخرى أو استخدم بريدك الإلكتروني.
        </p>
      )}
      {q.blocked&&<p role="alert" className="auth-error">الحساب موقوف حاليًا. تواصل مع إدارة المنصة.</p>}
      {q.rate&&<p role="alert" className="auth-error">تم إيقاف المحاولات المتكررة مؤقتًا. حاول بعد قليل.</p>}
      {q.unconfirmed&&<section className="notice"><p>يجب تأكيد البريد الإلكتروني أولًا.</p><form className="auth-form" action={resendConfirmation}><label>البريد الإلكتروني<input name="email" type="email" required/></label><button>إعادة إرسال رسالة التحقق</button></form></section>}
      {q.error && (
        <p className="auth-error" role="alert">
          تعذر تسجيل الدخول. تحقق من البريد الإلكتروني وكلمة المرور.
        </p>
      )}
      {q.sent && (
        <p className="auth-status" role="status">
          إذا كان الطلب متاحًا ستصلك رسالة على بريدك الإلكتروني.
        </p>
      )}
      {q.changed && (
        <p className="auth-status" role="status">
          تم تغيير كلمة المرور. سجل الدخول من جديد.
        </p>
      )}

      <form className="auth-form auth-login-form" action={login}>
        <input type="hidden" name="next" value={next} />
        <label htmlFor="auth-email-input">البريد الإلكتروني
          <input id="auth-email-input" name="email" type="email" dir="ltr" required autoComplete="username" placeholder="example@domain.com" autoCapitalize="none" spellCheck={false} />
        </label>
        <PasswordField />
        <div className="auth-login-options">
          <label className="auth-remember" title={`تذكرني لمدة ${days} يومًا`}><input type="checkbox" name="remember"/> تذكرني</label>
          <Link href="/forgot-password">نسيت كلمة المرور؟</Link>
        </div>
        <AuthSubmitButton />
      </form>
      {(providers.google||providers.facebook)&&<>
        <div className="auth-divider">أو</div>
        <form className="auth-form auth-social-form" action={oauth}>
          <input type="hidden" name="next" value={next} />
          {providers.google&&<button type="submit" name="provider" value="google" className="auth-oauth-btn"><GoogleIcon/><span>الدخول باستخدام Google</span></button>}
          {providers.facebook&&<button type="submit" name="provider" value="facebook" className="auth-oauth-btn"><span>الدخول باستخدام Facebook</span></button>}
        </form>
      </>}
      <div className="auth-login-signup"><span>ليس لديك حساب؟</span><Link href="/register">إنشاء حساب جديد</Link></div>
    </AuthFrame>
  );
}
