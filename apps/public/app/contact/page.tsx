import { publicMetadata } from '../../lib/seo';
import { PolicyFrame } from '../policy-frame';

export const metadata = publicMetadata('/contact', 'التواصل والدعم الفني');
export const dynamic = 'force-dynamic';

const SUPPORT_PHONE = '01011439841';
const SUPPORT_WA = '201011439841';

export default function Page() {
  const raw = process.env.PUBLIC_CONTACT_EMAIL?.trim() ?? '';
  const email = /^[A-Za-z0-9._+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}$/.test(raw) ? raw : '';

  return (
    <PolicyFrame title="التواصل والدعم الفني">
      <p>
        للاستفسارات المتعلقة بالمنصة، أو الإبلاغ عن مشكلة تقنية، أو طلب متعلق بالحساب والخصوصية
        وحقوق النشر، استخدم إحدى وسائل التواصل التالية:
      </p>

      <div
        style={{
          display: 'grid',
          gap: '12px',
          margin: '20px 0',
          padding: '18px',
          borderRadius: '16px',
          border: '1px solid var(--line)',
          background: 'var(--surface-alt, var(--ivory))',
        }}
      >
        <p style={{ margin: 0 }}>
          <strong>رقم الدعم الفني: </strong>
          <a href={`tel:${SUPPORT_PHONE}`} dir="ltr" style={{ fontWeight: 700, color: 'var(--accent-text)' }}>
            {SUPPORT_PHONE}
          </a>
        </p>
        <p style={{ margin: 0 }}>
          <strong>واتساب مباشر: </strong>
          <a
            href={`https://wa.me/${SUPPORT_WA}`}
            target="_blank"
            rel="noopener noreferrer"
            style={{ fontWeight: 700, color: 'var(--accent-text)', textDecoration: 'underline' }}
          >
            فتح محادثة واتساب مع الدعم الفني
          </a>
        </p>
        {email ? (
          <p style={{ margin: 0 }}>
            <strong>البريد الإلكتروني: </strong>
            <a href={`mailto:${email}`} dir="ltr" style={{ fontWeight: 700, color: 'var(--accent-text)' }}>
              {email}
            </a>
          </p>
        ) : (
          <p style={{ margin: 0, color: 'var(--muted)' }}>
            يمكنك أيضًا استخدام قنوات التواصل الرسمية الظاهرة في أسفل الصفحة.
          </p>
        )}
      </div>

      <h2>أنواع الرسائل التي يمكنك إرسالها</h2>
      <ul>
        <li>مشكلة تقنية في الحساب أو المشغّل أو الاختبارات.</li>
        <li>اقتراح لتطوير المنصة أو إضافة ميزة.</li>
        <li>استفسار عن الدورات أو المحتوى المنشور.</li>
        <li>ملاحظة أو بلاغ عن خطأ في نص أو تفريغ أو رابط.</li>
      </ul>

      <h2>ما الذي ترسله في رسالتك؟</h2>
      <p>
        اذكر نوع الطلب ورابط المادة إن وجد ووصف المشكلة ووسيلة مناسبة للرد. لا ترسل كلمة المرور أو
        رموز المصادقة أو مفاتيح الوصول مطلقًا.
      </p>
    </PolicyFrame>
  );
}
