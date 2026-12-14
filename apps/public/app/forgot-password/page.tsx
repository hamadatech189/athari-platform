import {noIndex} from '../../lib/seo';
export const metadata=noIndex;
import Link from 'next/link';
import {AuthFrame} from '../auth-frame';
import {reset} from '../auth-actions';

export default async function Page({searchParams}:{searchParams:Promise<Record<string,string|undefined>>}){const q=await searchParams;return <AuthFrame title="استعادة الحساب">{q.error&&<p className="auth-error" role="alert">تعذر إتمام الطلب. تحقق من البيانات أو حاول لاحقًا.</p>}{q.sent&&<p role="status">إذا كان الطلب متاحًا ستصلك رسالة على بريدك الإلكتروني.</p>}{q.changed&&<p role="status">تم تغيير كلمة المرور. سجل الدخول من جديد.</p>}<form className="auth-form" action={reset}><label>البريد الإلكتروني<input name="email" type="email" required autoComplete="email"/></label><button type="submit">استعادة الحساب</button></form><div className="auth-links"><Link href="/">الرئيسية</Link><Link href="/login">الدخول</Link></div></AuthFrame>;}
