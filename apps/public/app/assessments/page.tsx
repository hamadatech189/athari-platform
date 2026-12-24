import Link from 'next/link';
import { ClipboardCheck, Clock, ShieldCheck } from 'lucide-react';
import { supabase } from '../../lib/supabase';
import { requireAccount } from '../../lib/require-account';
import { Frame } from '../archive-ui';

export const dynamic = 'force-dynamic';

export default async function Assessments() {
  const c = await supabase();
  const user = await requireAccount('/assessments');

  const [{ data, error }, { data: myAttempts }] = await Promise.all([
    c
      .from('assessments')
      .select('id,title,description,assessment_type,duration_minutes,pass_mark,max_attempts,available_from,available_until,course_id,courses(title,slug)')
      .eq('status', 'Published')
      .order('created_at', { ascending: false })
      .limit(100),
    c
      .from('assessment_attempts')
      .select('assessment_id,status,score,max_score,passed')
      .eq('user_id', user.id)
      .order('started_at', { ascending: false })
      .limit(500),
  ]);

  return (
    <Frame>
      <div className="c6-intro">
        <div>
          <span className="eyebrow">قياس التحصيل العلمي</span>
          <h1>الاختبارات والامتحانات</h1>
          <p className="muted">اختبارات إلكترونية موثقة بتصحيح خادمي آمن ومتابعة دقيقة للنتائج.</p>
        </div>
      </div>

      {error ? (
        <p className="notice">تعذر تحميل الاختبارات.</p>
      ) : data?.length ? (
        <div className="section-grid">
          {data.map(a => {
            const attempts = (myAttempts ?? []).filter(x => x.assessment_id === a.id);
            const active = attempts.find(x => x.status === 'in_progress');
            const passed = attempts.some(x => x.passed === true);
            const courseObj = a.courses as unknown as { title?: string; slug?: string } | null;

            return (
              <article className="section-card" key={a.id} style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
                  <span className="edu-badge">
                    {a.assessment_type === 'exam' ? 'امتحان' : a.assessment_type === 'quiz' ? 'اختبار قصير' : 'تدريب'}
                  </span>
                  {passed && <span className="edu-badge edu-badge--success">مجتاز ✓</span>}
                  {active && <span className="edu-badge edu-badge--gold">محاولة جارية</span>}
                </div>

                <h2 style={{ fontSize: 18, margin: 0 }}>{a.title}</h2>
                {courseObj?.title && (
                  <small className="muted">تابع لدورة: {courseObj.title}</small>
                )}
                {a.description && <p style={{ margin: 0 }}>{a.description}</p>}

                <div style={{ display: 'flex', flexWrap: 'wrap', gap: 10, fontSize: 12, color: 'var(--muted)' }}>
                  <span style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }}>
                    <Clock size={13} aria-hidden="true" />
                    {a.duration_minutes ? `${a.duration_minutes} دقيقة` : 'وقت مفتوح'}
                  </span>
                  <span style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }}>
                    <ShieldCheck size={13} aria-hidden="true" />
                    النجاح: {a.pass_mark}%
                  </span>
                  {a.max_attempts && <span>المحاولات: {attempts.length} / {a.max_attempts}</span>}
                </div>

                <div style={{ marginTop: 'auto', paddingTop: 10, borderTop: '1px solid var(--line)' }}>
                  <Link href={`/assessments/${a.id}`} className="edu-btn edu-btn--primary" style={{ width: '100%' }}>
                    <ClipboardCheck size={16} aria-hidden="true" />
                    <span>{active ? 'استكمال المحاولة' : 'التفاصيل والبدء'}</span>
                  </Link>
                </div>
              </article>
            );
          })}
        </div>
      ) : (
        <p className="notice">لا توجد اختبارات منشورة حاليًا.</p>
      )}
    </Frame>
  );
}
