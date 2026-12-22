import Link from 'next/link';
import {redirect} from 'next/navigation';
import {supabase} from '../../lib/supabase';
import {noIndex} from '../../lib/seo';
import {AuthFrame} from '../auth-frame';
import {requestAccountClosure} from './actions';
export const metadata=noIndex;
export default async function Page({searchParams}:{searchParams:Promise<Record<string,string|undefined>>}){
 const query=await searchParams;const client=await supabase();const {data:{user},error}=await client.auth.getUser();if(error||!user)redirect('/login');
 const request=await client.from('account_closure_requests').select('status,created_at').eq('user_id',user.id).in('status',['pending','reviewing']).order('created_at',{ascending:false}).limit(1).maybeSingle();
 return <AuthFrame title="طلب إغلاق الحساب">
  <p>يمكنك تقديم طلب لإغلاق حسابك. الطلب لا يحذف الحساب تلقائيًا، بل ينتظر المراجعة وفق سياسة الاحتفاظ بالبيانات والتحقق من هوية صاحب الحساب.</p>
  {request.error?<p role="alert">تعذر التحقق من الطلبات الحالية. تأكد من تحديث قاعدة البيانات.</p>:request.data?<p role="status">لديك طلب {request.data.status==='reviewing'?'قيد المراجعة':'قيد الانتظار'} منذ {new Date(request.data.created_at).toLocaleDateString('ar-EG')}.</p>:<>
   {query.requested&&<p role="status">تم استلام طلبك. لن يتم إغلاق الحساب حتى مراجعته.</p>}
   {query.error&&<p role="alert">تعذر تقديم الطلب. تأكد من كتابة عبارة التأكيد الصحيحة أو حاول لاحقًا.</p>}
   <form action={requestAccountClosure} className="auth-form">
    <label>سبب الطلب (اختياري)<textarea name="reason" maxLength={1000} rows={4} style={{width:'100%',padding:12,background:'var(--surface)',color:'var(--text)',border:'1px solid var(--line)',borderRadius:9}}/></label>
    <label>اكتب «إغلاق حسابي» للتأكيد<input name="confirmation" required autoComplete="off" pattern="إغلاق حسابي"/></label>
    <button type="submit">إرسال طلب إغلاق الحساب للمراجعة</button>
   </form>
  </>}
  <div className="auth-links"><Link href="/account">العودة إلى الحساب</Link><Link href="/privacy">سياسة الخصوصية</Link><a href="/api/account-export">تصدير بياناتي أولًا</a></div>
 </AuthFrame>;
}
