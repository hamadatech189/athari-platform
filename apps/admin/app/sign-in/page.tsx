import {AuthFrame} from '../auth-frame';
import {PasswordField} from '../password-field';
import {login} from '../auth-actions';
export default async function Page({searchParams}:{searchParams:Promise<Record<string,string|undefined>>}){const q=await searchParams;return <AuthFrame title="دخول الإدارة"><p className="muted">للحسابات الإدارية المعتمدة فقط.</p>{q.error&&<p role="alert">تعذر تسجيل الدخول. تحقق من البيانات.</p>}<form className="auth-form" action={login}><label>البريد الإلكتروني<input type="email" name="email" required autoComplete="email"/></label><PasswordField/><button>دخول آمن</button></form></AuthFrame>;}
