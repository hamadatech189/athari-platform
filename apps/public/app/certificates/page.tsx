import Link from 'next/link';
import { Award } from 'lucide-react';
import { supabase } from '../../lib/supabase';
import { requireAccount } from '../../lib/require-account';
import { Frame } from '../archive-ui';
import { PrintCertificateButton } from './print-button';

export const dynamic = 'force-dynamic';

export default async function CertificatesPage({
  searchParams,
}: {
  searchParams: Promise<Record<string, string | undefined>>;
}) {
  const q = await searchParams;
  const user = await requireAccount('/certificates');
  const c = await supabase();

  const { data: certs, error } = await c
    .from('course_certificates')
    .select('id,course_id,certificate_code,student_name,course_title,issued_at,courses(slug)')
    .eq('user_id', user.id)
    .order('issued_at', { ascending: false });

  return (
    <Frame>
      <div className="c6-intro no-print">
        <div>
          <span className="eyebrow">سجل الإنجاز</span>
          <h1>شهاداتي وإنجازاتي</h1>
          <p className="muted">شهادات إتمام إلكترونية للدورات التي استوفيت متطلباتها (وليست إجازة علمية).</p>
        </div>
        <Link href="/courses" className="edu-btn edu-btn--outline">استعراض الدورات</Link>
      </div>

      {q.issued && (
        <p className="notice no-print" role="status">تم إصدار شهادة الإتمام بنجاح.</p>
      )}

      {error ? (
        <p className="notice">تعذر تحميل الشهادات حاليًا.</p>
      ) : certs?.length ? (
        <div style={{ display: 'grid', gap: 24 }}>
          {certs.map(cert => {
            const courseObj = cert.courses as unknown as { slug?: string } | null;
            return (
              <article className="edu-certificate" key={cert.id}>
                <div style={{ display: 'inline-flex', padding: 12, borderRadius: '50%', background: 'rgb(181 139 88 / 15%)', color: 'var(--gold)', marginBottom: 12 }}>
                  <Award size={32} aria-hidden="true" />
                </div>
                <p className="eyebrow">منصة تراث الشيخ إمام بن علي الأثري</p>
                <h2>شهادة إتمام دورة تعليمية</h2>
                <p style={{ marginTop: 14, fontSize: 17 }}>تشهد إدارة المنصة بأن الطالب / الطالبة:</p>
                <p style={{ fontSize: 24, fontWeight: 800, marginBlock: 8, color: 'var(--secondary)' }}>{cert.student_name}</p>
                <p style={{ fontSize: 16 }}>قد أتمّ متطلبات دراسة دورة:</p>
                <p style={{ fontSize: 21, fontWeight: 700, marginBlock: 8 }}>{cert.course_title}</p>
                <p className="muted" style={{ fontSize: 13, marginTop: 14 }}>
                  تاريخ الإصدار: {new Date(cert.issued_at).toLocaleDateString('ar-EG')} · رقم التحقق:{' '}
                  <strong dir="ltr">{cert.certificate_code}</strong>
                </p>
                <p className="muted" style={{ fontSize: 12, marginTop: 10 }}>
                  ملاحظة: هذه الوثيقة شهادة إتمام حضور واستيفاء لمساق تعليمي إلكتروني عبر المنصة، ولا تُقدَّم بوصفها إجازة علمية.
                </p>
                <div className="no-print" style={{ display: 'flex', justifyContent: 'center', gap: 10, marginTop: 18 }}>
                  <PrintCertificateButton />
                  {courseObj?.slug && (
                    <Link href={`/courses/${courseObj.slug}`} className="edu-btn edu-btn--outline">صفحة الدورة</Link>
                  )}
                </div>
              </article>
            );
          })}
        </div>
      ) : (
        <div className="edu-panel-card">
          <p className="muted">لم تحصل على شهادات إتمام بعد. التحق بإحدى الدورات وأكمل دروسها واختبارها النهائي لإصدار شهادتك.</p>
          <div style={{ marginTop: 12 }}>
            <Link href="/courses" className="edu-btn edu-btn--primary">تصفح الدورات التعليمية</Link>
          </div>
        </div>
      )}
    </Frame>
  );
}
