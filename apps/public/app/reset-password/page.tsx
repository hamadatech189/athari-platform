import {noIndex} from '../../lib/seo';
export const metadata=noIndex;
import Link from 'next/link';
import {AuthFrame} from '../auth-frame';
import {changePassword} from '../auth-actions';
import {PasswordField} from '../password-field';
export default async function Page({searchParams}:{searchParams:Promise<Record<string,string|undefined>>}){const q=await searchParams;return <AuthFrame title="تعيين كلمة مرور جديدة">{q.error&&<p className="auth-error" role="alert">تعذر إتمام الطلب. تحقق من البيانات أو حاول لاحقًا.</p>}{q.sent&&<p role="status">إذا كان الطلب متاحًا ستصلك رسالة على بريدك الإلكتروني.</p>}{q.changed&&<p role="status">تم تغيير كلمة المرور. سجل الدخول من جديد.</p>}<form className="auth-form" action={changePassword}><PasswordField fresh/><label>تأكيد كلمة المرور الجديدة<input name="confirm_password" type="password" minLength={12} maxLength={128} autoComplete="new-password" required/></label><p>12 حرفًا على الأقل، تتضمن حروفًا وأرقامًا.</p><button type="submit">تعيين كلمة مرور جديدة</button></form><div className="auth-links"><Link href="/">الرئيسية</Link><Link href="/login">الدخول</Link></div></AuthFrame>;}
