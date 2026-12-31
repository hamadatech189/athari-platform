import {redirect} from 'next/navigation';
import {adminIdentity} from '../../lib/access';
import {AuthFrame} from '../auth-frame';
import {changeInitialPassword} from './actions';

export const dynamic='force-dynamic';
export default async function ChangePassword({searchParams}:{searchParams:Promise<{error?:string}>}){
 const {c,user}=await adminIdentity();
 const {data:claims,error:claimsError}=await c.auth.getClaims();
 if(claimsError||claims?.claims?.aal!=='aal2')redirect('/mfa');
 const {data,error}=await c.from('admin_staff_accounts')
  .select('must_change_password').eq('user_id',user.id).maybeSingle();
 if(error)redirect('/denied');
 if(!data?.must_change_password)redirect('/secure-panel');
 const q=await searchParams;
 return <AuthFrame title="تغيير كلمة المرور الأولية">
  <p>لحماية الحساب، اختر كلمة مرور خاصة بك قبل دخول لوحة الإدارة.</p>
  {q.error&&<p role="alert" className="auth-alert auth-alert--error">لم يتم تغيير كلمة المرور. تأكد من قوتها وتطابق الحقلين.</p>}
  <form className="auth-form" action={changeInitialPassword}>
   <label>كلمة المرور الجديدة<input type="password" name="password" autoComplete="new-password" minLength={12} maxLength={72} required/></label>
   <label>تأكيد كلمة المرور<input type="password" name="confirmation" autoComplete="new-password" minLength={12} maxLength={72} required/></label>
   <button type="submit">حفظ كلمة المرور والدخول</button>
  </form>
 </AuthFrame>;
}
