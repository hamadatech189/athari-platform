import Link from 'next/link';
import {notFound} from 'next/navigation';
import {AuthFrame} from '../auth-frame';
import {supabase} from '../../lib/supabase';
import {acceptAdminInvite} from '../(manage)/actions';

export default async function Page({searchParams}:{searchParams:Promise<{token?:string}>}){
 const {token}=await searchParams;
 if(!token||!/^[a-f0-9]{64}$/.test(token))notFound();
 const c=await supabase();
 const {data,error}=await c.auth.getUser();
 if(error||!data.user)return <AuthFrame title="قبول دعوة الإدارة"><p>سجّل الدخول أولًا بالحساب الذي استلم الدعوة، ثم افتح رابط الدعوة مرة أخرى.</p><p><Link href="/sign-in">الانتقال إلى تسجيل الدخول</Link></p><p className="muted">تأكد أن البريد الإلكتروني للحساب يطابق البريد الذي أُرسلت إليه الدعوة.</p></AuthFrame>;
 return <AuthFrame title="تأكيد دعوة الإدارة"><p>أنت مسجل الدخول بالبريد: <strong>{data.user.email}</strong></p><p>سيتم تفعيل الدور المرتبط بالدعوة بعد التأكد من تطابق البريد الإلكتروني وصلاحية الرابط.</p><form className="auth-form" action={acceptAdminInvite}><input type="hidden" name="token" value={token}/><button>قبول الدعوة</button></form></AuthFrame>;
}
