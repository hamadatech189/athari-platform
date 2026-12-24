import { notFound } from 'next/navigation';
import Link from 'next/link';
import { Award, CheckCircle2, Clock, XCircle } from 'lucide-react';
import { supabase } from '../../../../lib/supabase';
import { requireAccount } from '../../../../lib/require-account';
import { Frame } from '../../../archive-ui';

export const dynamic = 'force-dynamic';

export default async function Result({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Promise<{ attempt?: string }>;
}) {
  const { id } = await params;
  const { attempt: attemptId } = await searchParams;
  const c = await supabase();
  const user = await requireAccount('/assessments');
  if (!attemptId) notFound();

  const [{ data: a, error }, { data: assessment }] = await Promise.all([
    c
      .from('assessment_attempts')
      .select('id,status,score,max_score,passed,started_at,submitted_at')
      .eq('id', attemptId)
      .eq('assessment_id', id)
      .eq('user_id', user.id)
      .maybeSingle(),
    c
      .from('assessments')
      .select('id,title,pass_mark,show_answers_after_submit,show_result_immediately')
      .eq('id', id)
      .maybeSingle(),
  ]);

  if (error || !a || a.status === 'in_progress') notFound();

  const pending = a.status === 'submitted';
  const expired = a.status === 'expired';
  const showBreakdown = Boolean(assessment?.show_answers_after_submit) && a.status === 'graded';

  const [{ data: questions }, { data: answers }, { data: options }] = showBreakdown
    ? await Promise.all([
        c.from('assessment_questions').select('id,question_text,question_type,points,explanation,display_order').eq('assessment_id', id).order('display_order'),
        c.from('assessment_answers').select('question_id,selected_option_ids,answer_text,awarded_points,is_correct,grader_feedback').eq('attempt_id', attemptId),
        c.from('assessment_options_public').select('id,question_id,option_text').order('display_order'),
      ])
    : [{ data: [] }, { data: [] }, { data: [] }];

  const answerMap = new Map((answers ?? []).map(ans => [ans.question_id, ans]));
  const maxScore = Number(a.max_score ?? 0);
  const score = Number(a.score ?? 0);
  const pct = maxScore > 0 ? Math.round((score / maxScore) * 1000) / 10 : 0;

  return (
    <Frame>
      <article className="panel archive-detail" style={{ display: 'grid', gap: 18 }}>
        <span className="eyebrow">نتيجة الاختبار</span>
        <h1 style={{ margin: 0 }}>{assessment?.title ?? 'نتيجة المحاولة'}</h1>

        {expired ? (
          <div className="auth-error">
            <Clock size={18} style={{ display: 'inline', marginInlineEnd: 6 }} />
            <span>انتهى الوقت المحدد للاختبار قبل التسليم.</span>
          </div>
        ) : pending ? (
          <div className="notice">
            <p style={{ margin: 0 }}>
              تم تسليم إجاباتك بنجاح. يتضمن هذا الاختبار أسئلة مقالية أو قصيرة تحتاج إلى تصحيح يدوي من المعلم، وسيصلك إشعار فور اعتماد النتيجة النهائية.
            </p>
          </div>
        ) : (
          <div className="edu-stats-grid">
            <div className="edu-stat-card">
              <small className="muted">الدرجة النهائية</small>
              <strong>{score} / {maxScore}</strong>
            </div>
            <div className="edu-stat-card">
              <small className="muted">النسبة المئوية</small>
              <strong>{pct}%</strong>
            </div>
            <div className="edu-stat-card">
              <small className="muted">الحالة</small>
              <strong style={{ color: a.passed ? 'var(--success)' : 'var(--danger)', display: 'flex', alignItems: 'center', gap: 6 }}>
                {a.passed ? <Award size={22} /> : <XCircle size={22} />}
                <span>{a.passed ? 'ناجح' : 'لم يجتز'}</span>
              </strong>
            </div>
          </div>
        )}

        <p className="muted" style={{ fontSize: 13 }}>
          تاريخ البدء: {new Date(a.started_at).toLocaleString('ar-EG')}
          {a.submitted_at && ` · تاريخ التسليم: ${new Date(a.submitted_at).toLocaleString('ar-EG')}`}
        </p>

        {showBreakdown && (questions ?? []).length > 0 && (
          <section style={{ display: 'grid', gap: 14, marginTop: 8 }}>
            <h2>مراجعة الإجابات</h2>
            {(questions ?? []).map((q, idx) => {
              const ans = answerMap.get(q.id);
              const qOpts = (options ?? []).filter(o => o.question_id === q.id);
              const selectedLabels = qOpts
                .filter(o => (ans?.selected_option_ids ?? []).includes(o.id))
                .map(o => o.option_text);

              return (
                <div
                  key={q.id}
                  style={{
                    padding: 16,
                    borderRadius: 14,
                    border: '1px solid var(--line)',
                    background: 'var(--surface-subtle)',
                    display: 'grid',
                    gap: 8,
                  }}
                >
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 8 }}>
                    <strong>{idx + 1}. {q.question_text}</strong>
                    <span className={`edu-badge${ans?.is_correct ? ' edu-badge--success' : ''}`}>
                      {ans?.is_correct ? <CheckCircle2 size={13} /> : <XCircle size={13} />}
                      <span>{ans?.awarded_points ?? 0} / {q.points}</span>
                    </span>
                  </div>
                  <p style={{ fontSize: 14, margin: 0 }}>
                    <strong>إجابتك: </strong>
                    {ans?.answer_text || (selectedLabels.length ? selectedLabels.join('، ') : 'لم تُجب')}
                  </p>
                  {ans?.grader_feedback && (
                    <p style={{ fontSize: 13, color: 'var(--accent-text)', margin: 0 }}>
                      <strong>ملاحظة المصحح: </strong>{ans.grader_feedback}
                    </p>
                  )}
                  {q.explanation && (
                    <p className="muted" style={{ fontSize: 13, margin: 0 }}>
                      <strong>التوضيح العلمي: </strong>{q.explanation}
                    </p>
                  )}
                </div>
              );
            })}
          </section>
        )}

        <div className="auth-links">
          <Link href={`/assessments/${id}`}>العودة إلى الاختبار</Link>
          <Link href="/assessments">جميع الاختبارات</Link>
          <Link href="/student">لوحة الطالب</Link>
        </div>
      </article>
    </Frame>
  );
}
