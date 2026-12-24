import { notFound, redirect } from 'next/navigation';
import Link from 'next/link';
import { Calendar, Clock, PlayCircle } from 'lucide-react';
import { supabase } from '../../../lib/supabase';
import { requireAccount } from '../../../lib/require-account';
import { Frame } from '../../archive-ui';
import { startAssessment } from '../../assessment-actions';
import { ExamRunner, type ExamQuestion } from './exam-runner';

export const dynamic = 'force-dynamic';
type Search = Promise<Record<string, string | undefined>>;

function deterministicShuffle<T>(items: T[], seedText: string): T[] {
  const arr = [...items];
  let seed = 0;
  for (let i = 0; i < seedText.length; i++) {
    seed = (seed * 31 + seedText.charCodeAt(i)) >>> 0;
  }
  for (let i = arr.length - 1; i > 0; i--) {
    seed = (seed * 1664525 + 1013904223) >>> 0;
    const j = seed % (i + 1);
    [arr[i], arr[j]] = [arr[j], arr[i]];
  }
  return arr;
}

async function loadAttempts(c: Awaited<ReturnType<typeof supabase>>, id: string, userId: string) { const { data: attempts } = await c.from('assessment_attempts').select('id,status,started_at,submitted_at,score,max_score,passed').eq('assessment_id', id).eq('user_id', userId).order('started_at', { ascending: false }).limit(20); return { attempts, now: Date.now() }; }
export default async function AssessmentPage({
  params,
  searchParams,
}: {
  params: Promise<{ id: string }>;
  searchParams: Search;
}) {
  const { id } = await params;
  const q = await searchParams;
  const c = await supabase();
  const user = await requireAccount('/assessments');

  const { data: assessment, error } = await c
    .from('assessments')
    .select('id,title,description,assessment_type,duration_minutes,pass_mark,max_attempts,shuffle_questions,shuffle_options,show_answers_after_submit,display_mode,available_from,available_until')
    .eq('id', id)
    .eq('status', 'Published')
    .maybeSingle();
  if (error || !assessment) notFound();

  const { attempts, now } = await loadAttempts(c, id, user.id);

  const attemptId = q.attempt;
  if (!attemptId) {
    const completed = (attempts ?? []).filter(x => x.status !== 'in_progress').length;
    const active = (attempts ?? []).find(x => x.status === 'in_progress');

    const notOpened = assessment.available_from && Date.parse(assessment.available_from) > now;
    const closed = assessment.available_until && Date.parse(assessment.available_until) <= now;

    return (
      <Frame>
        <article className="panel archive-detail" style={{ display: 'grid', gap: 16 }}>
          <span className="eyebrow">
            {assessment.assessment_type === 'exam' ? 'امتحان رسمي' : assessment.assessment_type === 'quiz' ? 'اختبار قصير' : 'تدريب علمي'}
          </span>
          <h1 style={{ margin: 0 }}>{assessment.title}</h1>
          {assessment.description && <p className="archive-prose" style={{ margin: 0 }}>{assessment.description}</p>}

          <div className="edu-stats-grid">
            <div className="edu-stat-card">
              <small className="muted">مدة الاختبار</small>
              <strong>{assessment.duration_minutes ? `${assessment.duration_minutes} دقيقة` : 'مفتوح'}</strong>
            </div>
            <div className="edu-stat-card">
              <small className="muted">درجة النجاح</small>
              <strong>{assessment.pass_mark}%</strong>
            </div>
            <div className="edu-stat-card">
              <small className="muted">المحاولات المسموحة</small>
              <strong>{assessment.max_attempts ?? 'غير محدودة'}</strong>
            </div>
          </div>

          {(assessment.available_from || assessment.available_until) && (
            <p className="muted" style={{ display: 'flex', alignItems: 'center', gap: 8, fontSize: 13 }}>
              <Calendar size={15} aria-hidden="true" />
              <span>
                {assessment.available_from && `يفتح: ${new Date(assessment.available_from).toLocaleString('ar-EG')} `}
                {assessment.available_until && `· يُغلق: ${new Date(assessment.available_until).toLocaleString('ar-EG')}`}
              </span>
            </p>
          )}

          {q.error && (
            <p className="auth-error" role="alert">
              تعذر بدء الاختبار. قد تكون نافذة الاختبار مغلقة، أو يتطلب الالتحاق بالدورة، أو استنفدت المحاولات.
            </p>
          )}

          {active ? (
            <div className="notice" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 10 }}>
              <span>لديك محاولة قيد التنفيذ لم تُسلّم بعد.</span>
              <Link href={`/assessments/${id}?attempt=${active.id}`} className="edu-btn edu-btn--primary">
                <Clock size={16} aria-hidden="true" />
                <span>استكمال المحاولة الحالية</span>
              </Link>
            </div>
          ) : notOpened ? (
            <p className="notice">لم يفتح موعد هذا الاختبار بعد.</p>
          ) : closed ? (
            <p className="notice">انتهت فترة إتاحة هذا الاختبار.</p>
          ) : assessment.max_attempts !== null && completed >= assessment.max_attempts ? (
            <p className="notice">استنفدت جميع المحاولات المسموح بها لهذا الاختبار.</p>
          ) : (
            <form action={startAssessment}>
              <input type="hidden" name="assessment_id" value={id} />
              <button type="submit" className="edu-btn edu-btn--secondary">
                <PlayCircle size={17} aria-hidden="true" />
                <span>ابدأ الاختبار الآن</span>
              </button>
            </form>
          )}

          <section style={{ marginTop: 12 }}>
            <h2>سجل محاولاتك السابقة</h2>
            {(attempts ?? []).filter(x => x.status !== 'in_progress').length ? (
              <div style={{ display: 'grid', gap: 10 }}>
                {(attempts ?? [])
                  .filter(x => x.status !== 'in_progress')
                  .map(x => (
                    <div
                      key={x.id}
                      style={{
                        display: 'flex',
                        justifyContent: 'space-between',
                        alignItems: 'center',
                        flexWrap: 'wrap',
                        gap: 10,
                        padding: '12px 16px',
                        borderRadius: 12,
                        border: '1px solid var(--line)',
                        background: 'var(--surface-subtle)',
                      }}
                    >
                      <div>
                        <strong>{new Date(x.started_at).toLocaleString('ar-EG')}</strong>
                        <p className="muted" style={{ fontSize: 13 }}>
                          {x.status === 'expired'
                            ? 'انتهى الوقت'
                            : x.status === 'submitted'
                              ? 'بانتظار التصحيح اليدوي'
                              : `${x.score ?? 0} / ${x.max_score ?? 0} (${x.passed ? 'ناجح' : 'لم يجتز'})`}
                        </p>
                      </div>
                      <Link href={`/assessments/${id}/result?attempt=${x.id}`} className="edu-btn edu-btn--outline">
                        عرض النتيجة
                      </Link>
                    </div>
                  ))}
              </div>
            ) : (
              <p className="muted">لم تقم بأي محاولة مكتملة بعد.</p>
            )}
          </section>
        </article>
      </Frame>
    );
  }

  const { data: attempt } = await c
    .from('assessment_attempts')
    .select('id,status,started_at')
    .eq('id', attemptId)
    .eq('assessment_id', id)
    .eq('user_id', user.id)
    .maybeSingle();

  if (!attempt || attempt.status !== 'in_progress') {
    redirect(`/assessments/${id}/result?attempt=${attemptId}`);
  }

  const [{ data: questions, error: qError }, { data: options }, { data: answers }] = await Promise.all([
    c
      .from('assessment_questions')
      .select('id,question_text,question_type,points,display_order')
      .eq('assessment_id', id)
      .order('display_order'),
    c.from('assessment_options_public').select('id,question_id,option_text,display_order').order('display_order'),
    c.from('assessment_answers').select('question_id,selected_option_ids,answer_text').eq('attempt_id', attemptId),
  ]);

  if (qError || !questions?.length) {
    return (
      <Frame>
        <p className="notice">لا توجد أسئلة جاهزة لهذا الامتحان حاليًا.</p>
      </Frame>
    );
  }

  const orderedQuestions = assessment.shuffle_questions
    ? deterministicShuffle(questions, attemptId)
    : questions;

  const runnerQuestions: ExamQuestion[] = orderedQuestions.map(question => {
    const qOpts = (options ?? []).filter(o => o.question_id === question.id);
    const finalOpts = assessment.shuffle_options
      ? deterministicShuffle(qOpts, `${attemptId}:${question.id}`)
      : qOpts;
    return {
      id: question.id,
      question_text: question.question_text,
      question_type: question.question_type as ExamQuestion['question_type'],
      points: Number(question.points),
      options: finalOpts.map(o => ({ id: o.id, option_text: o.option_text })),
    };
  });

  // Compute earliest hard deadline between duration_minutes and available_until
  const startedMs = Date.parse(attempt.started_at);
  const durationDeadline = assessment.duration_minutes ? startedMs + assessment.duration_minutes * 60 * 1000 : null;
  const closeDeadline = assessment.available_until ? Date.parse(assessment.available_until) : null;
  const deadlineMs =
    durationDeadline && closeDeadline
      ? Math.min(durationDeadline, closeDeadline)
      : durationDeadline ?? closeDeadline;
  const deadlineIso = deadlineMs ? new Date(deadlineMs).toISOString() : null;

  return (
    <Frame>
      <ExamRunner
        assessmentId={id}
        attemptId={attemptId}
        title={assessment.title}
        displayMode={(assessment.display_mode as 'one_by_one' | 'all_at_once') ?? 'one_by_one'}
        deadlineIso={deadlineIso}
        questions={runnerQuestions}
        initialAnswers={(answers ?? []).map(a => ({
          question_id: a.question_id,
          selected_option_ids: (a.selected_option_ids ?? []) as string[],
          answer_text: a.answer_text ?? '',
        }))}
      />
    </Frame>
  );
}
