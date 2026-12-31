import {noIndex} from '../../lib/seo';
export const metadata=noIndex;
import Link from 'next/link';
import {AuthFrame} from '../auth-frame';
import {reset,verifyRecoveryCode} from '../auth-actions';
export default async function Page({searchParams}:{searchParams:Promise<Record<string,string|undefined>>}){
 const q=await searchParams;
 return <AuthFrame title="استعادة كلمة المرور" subtitle="أدخل بريد حسابك لإرسال طلب استعادة آمن.">
 {q.error&&<p className="auth-error" role="alert">تعذر إتمام الطلب. تحقق من البريد ورمز التحقق وحاول مجددًا.</p>}
 {q.sent?<><p role="status">إذا كان البريد مسجلًا، فستصلك رسالة تحتوي على رابط آمن أو رمز الاستعادة. افتح الرابط في المتصفح نفسه الذي طلبت منه الاستعادة، أو أدخل الرمز إن ظهر في الرسالة. تحقق أيضًا من مجلد البريد غير الهام.</p>
 <form className="auth-form" action={verifyRecoveryCode}><label>البريد الإلكتروني<input name="email" type="email" required autoComplete="email"/></label><label>رمز التحقق المرسل إلى بريدك<input name="token" inputMode="numeric" autoComplete="one-time-code" required minLength={6} maxLength={12} pattern="[0-9]{6,12}"/></label><button type="submit">التحقق من الرمز</button></form><Link href="/forgot-password">طلب إرسال رمز جديد</Link></>:
 <form className="auth-form" action={reset}><label>البريد الإلكتروني<input name="email" type="email" required autoComplete="email"/></label><button type="submit">إرسال رسالة الاستعادة</button></form>}
 <div className="auth-links"><Link href="/">الرئيسية</Link><Link href="/login">العودة لتسجيل الدخول</Link></div>
 </AuthFrame>;
}
