import Link from 'next/link';
import {identity} from '../../lib/identity';
import {publicMetadata} from '../../lib/seo';
import {Header,Footer} from '../site-chrome';

export const metadata=publicMetadata('/help','المساعدة');

export default async function HelpPage(){
 const branding=await identity();
 return <><Header/><main id="main" className="shell section-block"><article className="panel">
  <span className="eyebrow">المساعدة والدعم</span><h1>كيف يمكننا مساعدتك؟</h1>
  <h2>العثور على المواد</h2><p>استخدم <Link href="/search">البحث</Link> أو قائمة المنصة للوصول إلى الكتب والدروس والسلاسل والمواد المنشورة.</p>
  <h2>الحساب والمكتبة</h2><p>يمكنك <Link href="/login">تسجيل الدخول</Link> للوصول إلى <Link href="/library">مكتبتك الشخصية</Link> وبيانات حسابك.</p>
  <h2>نسيت كلمة المرور؟</h2><p>استخدم صفحة <Link href="/forgot-password">استعادة كلمة المرور</Link> واتبع التعليمات التي تصلك على بريدك.</p>
  <h2>التواصل مع الدعم</h2><p>رقم الدعم الفني: <a href={`tel:${branding.support_phone.replace(/[^+0-9]/g,'')}`} dir="ltr">{branding.support_phone}</a></p>
  <p>يمكنك أيضًا مراجعة <Link href="/contact">صفحة التواصل</Link>. لا ترسل كلمة المرور أو رموز التحقق لأي شخص.</p>
 </article></main><Footer/></>;
}
