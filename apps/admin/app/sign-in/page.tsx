import { AlertCircle, Mail, KeyRound } from 'lucide-react';
import Link from 'next/link';
import { AuthFrame } from '../auth-frame';
import { PasswordField } from '../password-field';
import { AdminSubmitButton } from '../auth-submit';
import { login } from '../auth-actions';

export default async function Page({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | undefined>>;
}) {
  const q = await searchParams;
  return (
    <AuthFrame title="دخول لوحة الإدارة">
      <p className="muted">أدخل بيانات الحساب الإداري المعتمد.</p>
      {q.error && (
        <p className="auth-alert auth-alert--error" role="alert">
          <AlertCircle size={18} aria-hidden="true" />
          <span>تعذر تسجيل الدخول. تحقق من اسم المستخدم أو البريد الإلكتروني وكلمة المرور.</span>
        </p>
      )}
      <form className="auth-form" action={login}>
        <div className="auth-field">
          <label htmlFor="admin-email-input">اسم المستخدم أو البريد الإلكتروني</label>
          <div className="auth-input-wrap">
            <Mail size={17} className="auth-input-icon" aria-hidden="true" />
            <input
              id="admin-email-input"
              name="email"
              type="text"
              required
              autoComplete="username"
              dir="ltr"
              placeholder="name@example.com"
              autoCapitalize="none" spellCheck={false}
            />
          </div>
        </div>
        <PasswordField />
        <AdminSubmitButton />
      </form>
      <div className="admin-auth-recovery"><KeyRound size={18} aria-hidden="true"/><div><Link href="https://imam-alathri.cc/forgot-password?from=admin">نسيت كلمة المرور؟</Link><p>استعدها عبر بريد حسابك المسجّل. إذا كان حسابك الإداري باسم مستخدم فقط، تواصل مع مالك المنصة. التحقق الثنائي يبقى مطلوبًا بعد الاستعادة.</p></div></div>
    </AuthFrame>
  );
}
