import {publicMetadata} from '../../lib/seo';
import {PolicyFrame} from '../policy-frame';
import {identity} from '../../lib/identity';
export const metadata=publicMetadata('/contact','التواصل والإبلاغ');
export const dynamic='force-dynamic';
export default async function Page(){const branding=await identity();const raw=process.env.PUBLIC_CONTACT_EMAIL?.trim()??''; const email=/^[A-Za-z0-9._+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}$/.test(raw)?raw:'';return <PolicyFrame title="التواصل والإبلاغ"><p>للاستفسارات المتعلقة بالمنصة، أو الإبلاغ عن خطأ في المحتوى، أو طلب متعلق بالحساب والخصوصية وحقوق النشر، استخدم وسيلة التواصل التالية.</p><p>الدعم الفني: <a href={`tel:${branding.support_phone.replace(/[^+0-9]/g,'')}`} dir="ltr">{branding.support_phone}</a></p>{email?<p>البريد الإلكتروني: <a href={`mailto:${email}`} dir="ltr">{email}</a></p>:<p>لم يُضبط بريد التواصل بعد. يمكن استخدام قنوات التواصل الرسمية الظاهرة في أسفل الصفحة إن كانت متاحة.</p>}<h2>ما الذي ترسله؟</h2><p>اذكر نوع الطلب ورابط المادة إن وجد ووصف المشكلة ووسيلة مناسبة للرد. لا ترسل كلمة المرور أو رموز المصادقة أو مفاتيح الوصول.</p></PolicyFrame>;}
