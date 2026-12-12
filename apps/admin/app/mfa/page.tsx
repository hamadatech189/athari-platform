import {redirect} from 'next/navigation';
import {adminIdentity} from '../../lib/access';
import {AuthFrame} from '../auth-frame';
import {verify,logout} from '../auth-actions';
import {Enroll} from './enroll';
export default async function Page({searchParams}:{searchParams:Promise<Record<string,string|undefined>>}){const {c}=await adminIdentity();const {data:claims}=await c.auth.getClaims();if(claims?.claims?.aal==='aal2')redirect('/dashboard');const {data,error}=await c.auth.mfa.listFactors();const q=await searchParams;return <AuthFrame title="التحقق الثنائي">{q.error&&<p role="alert">الرمز غير صحيح أو انتهت صلاحيته. إذا كان الإعداد جديدًا أعد إنشاء المفتاح.</p>}{error||!data?<p role="alert">تعذر قراءة عوامل المصادقة.</p>:data.totp.length?<form className="auth-form" action={verify}><label>عامل التحقق<select name="factorId">{data.totp.map(f=><option key={f.id} value={f.id}>{f.friendly_name||'تطبيق المصادقة'}</option>)}</select></label><label>رمز التحقق<input name="code" inputMode="numeric" pattern="[0-9]{6}" autoComplete="one-time-code" required/></label><button>تحقق</button></form>:<Enroll/>}<form className="auth-form" action={logout}><button>خروج</button></form></AuthFrame>;}
