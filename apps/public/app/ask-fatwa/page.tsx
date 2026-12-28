import Link from 'next/link';
import {cookies} from 'next/headers';
import {publicMetadata} from '../../lib/seo';
import {submitFatwaQuestion} from '../fatwa-actions';
import {Frame} from '../archive-ui';
export const metadata=publicMetadata('/ask-fatwa','أرسل سؤالك الشرعي','أرسل سؤالك الشرعي ليصل إلى فريق مراجعة الفتاوى.');
export default async function Page({searchParams}:{searchParams:Promise<Record<string,string|undefined>>}){
 const q=await searchParams;
 const token=q.sent?(await cookies()).get('athari-fatwa-tracking')?.value:undefined;
 return <Frame><article className="panel archive-detail"><span className="eyebrow">تواصل علمي</span><h1>أرسل سؤالك الشرعي</h1>
 <p>اكتب سؤالك واختر التصنيف المناسب. سيراجع فريق المنصة السؤال، وإذا أرسلت سؤالك بعد تسجيل الدخول، ستجد الرد الخاص في صفحة حسابك ويصلك إشعار داخل المنصة. يمكن للزائر متابعة حالة السؤال والرد باستخدام رمز المتابعة الخاص، دون الحاجة إلى تسجيل الدخول.</p>
 {q.sent&&<p className="notice" role="status">تم استلام سؤالك بنجاح، شكرًا لثقتك.</p>}
 {token&&<section className="notice"><h2>رمز متابعة سؤالك</h2><p>احتفظ بالرمز في مكان آمن؛ من يملكه يمكنه قراءة الرد الخاص.</p><code dir="ltr" style={{overflowWrap:"anywhere"}}>{token}</code><p><Link href="/ask-fatwa/track?lookup=1">متابعة السؤال</Link></p></section>}
 {q.error&&<p className="auth-error" role="alert">تعذر إرسال السؤال. راجع البيانات وحاول مرة أخرى.</p>}
 <form className="auth-form" action={submitFatwaQuestion}>
 <label>الاسم (اختياري)<input name="full_name" minLength={2} maxLength={160}/></label>
 <label>البريد الإلكتروني (اختياري)<input name="email" type="email" maxLength={254}/></label>
 <label>رقم الهاتف (اختياري)<input name="phone" type="tel" dir="ltr" maxLength={24}/></label>
 <label>تصنيف السؤال<select name="topic" required defaultValue=""><option value="" disabled>اختر التصنيف</option><option>العقيدة</option><option>الفقه والعبادات</option><option>المعاملات</option><option>السلوك والآداب</option><option>الأسرة</option><option>القرآن وعلومه</option><option>الحديث</option><option>أخرى</option></select></label>
 <label>السؤال<textarea name="question" required minLength={10} maxLength={12000} rows={7}/></label>
 <label><input type="checkbox" name="consent" required/> أوافق على معالجة بياناتي وسؤالي للرد عليه وفق <Link href="/privacy">سياسة الخصوصية</Link>.</label>
 <button type="submit">إرسال السؤال للمراجعة</button>
 </form>
 <div className="auth-links"><Link href="/ask-fatwa/track">متابعة سؤال سابق</Link><Link href="/fatwas">تصفح الفتاوى المنشورة</Link><Link href="/">الرئيسية</Link></div>
 </article></Frame>;
}
