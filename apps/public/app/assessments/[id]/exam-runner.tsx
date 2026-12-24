'use client';

import { useCallback, useEffect,  useRef, useState, useSyncExternalStore } from 'react';
import { useRouter } from 'next/navigation';
import { AlertTriangle, CheckCircle2, ChevronLeft, ChevronRight, Clock, Cloud, CloudOff, Send } from 'lucide-react';

export type ExamQuestion = {
  id: string;
  question_text: string;
  question_type: 'single_choice' | 'multiple_choice' | 'true_false' | 'fill_blank' | 'short_answer' | 'essay';
  points: number;
  options: { id: string; option_text: string }[];
};

export type InitialAnswer = {
  question_id: string;
  selected_option_ids: string[];
  answer_text: string;
};

type AnswerState = Record<string, { options: string[]; text: string }>;
const subscribeClock = (notify: () => void) => { const id = setInterval(notify, 1000); return () => clearInterval(id); };
const getClock = () => Math.floor(Date.now() / 1000);
const getServerClock = () => null;

function formatSeconds(sec: number): string {
  const s = Math.max(0, Math.floor(sec));
  const h = Math.floor(s / 3600);
  const m = Math.floor((s % 3600) / 60);
  const r = s % 60;
  if (h > 0) return `${h}:${String(m).padStart(2, '0')}:${String(r).padStart(2, '0')}`;
  return `${String(m).padStart(2, '0')}:${String(r).padStart(2, '0')}`;
}

export function ExamRunner({
  assessmentId,
  attemptId,
  title,
  displayMode,
  deadlineIso,
  questions,
  initialAnswers,
}: {
  assessmentId: string;
  attemptId: string;
  title: string;
  displayMode: 'one_by_one' | 'all_at_once';
  deadlineIso: string | null;
  questions: ExamQuestion[];
  initialAnswers: InitialAnswer[];
}) {
  const router = useRouter();
  const storageKey = `athari-exam-draft:${attemptId}`;

  const [answers, setAnswers] = useState<AnswerState>(() => {
    const map: AnswerState = {};
    for (const a of initialAnswers) {
      map[a.question_id] = { options: a.selected_option_ids ?? [], text: a.answer_text ?? '' };
    }
    return map;
  });

  const [currentIndex, setCurrentIndex] = useState(0);
  const [reviewMode, setReviewMode] = useState(false);
  const [saveState, setSaveState] = useState<'idle' | 'saving' | 'saved' | 'offline'>('idle');
  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const now = useSyncExternalStore<number | null>(subscribeClock, getClock, getServerClock);
  const remaining = deadlineIso && now !== null ? Math.max(0, Math.floor((Date.parse(deadlineIso) - now * 1000) / 1000)) : null;

  const pendingSaves = useRef<Map<string, ReturnType<typeof setTimeout>>>(new Map());
  const submittedOnce = useRef(false);

  // Restore any unsynced local draft on mount
  const rawDraft = useSyncExternalStore(() => () => {}, () => { try { return localStorage.getItem(storageKey); } catch { return null; } }, () => null);
  const [loadedDraft, setLoadedDraft] = useState<{ key: string; raw: string | null }>({ key: storageKey, raw: null });
  if (loadedDraft.key !== storageKey || loadedDraft.raw !== rawDraft) {
  setLoadedDraft({ key: storageKey, raw: rawDraft });
  if (rawDraft) { try { const draft = JSON.parse(rawDraft) as AnswerState; if (draft && typeof draft === 'object') setAnswers(prev => ({ ...prev, ...draft })); } catch { /* ignore */ } }
}

  const persistAnswer = useCallback(
    async (questionId: string, nextVal: { options: string[]; text: string }) => {
      setSaveState('saving');
      setErrorMsg('');
      try {
        const res = await fetch('/api/exam', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            action: 'save',
            attempt_id: attemptId,
            question_id: questionId,
            selected_option_ids: nextVal.options,
            answer_text: nextVal.text,
          }),
        });
        if (!res.ok) {
          const d = (await res.json().catch(() => ({}))) as { error?: string };
          if (res.status === 409) {
            setErrorMsg(d.error || 'انتهى وقت الاختبار أو أُغلقت المحاولة.');
          }
          setSaveState('offline');
          return;
        }
        setSaveState('saved');
      } catch {
        setSaveState('offline');
      }
    },
    [attemptId],
  );

  const handleSubmit = useCallback(async () => {
    if (submittedOnce.current || submitting) return;
    submittedOnce.current = true;
    setSubmitting(true);
    setErrorMsg('');

    // Clear pending timers and flush all dirty answers first
    for (const timer of pendingSaves.current.values()) clearTimeout(timer);
    pendingSaves.current.clear();

    try {
      const res = await fetch('/api/exam', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'submit', attempt_id: attemptId }),
      });
      if (!res.ok) {
        const data = (await res.json().catch(() => ({}))) as { error?: string };
        throw new Error(data.error || 'تعذر تسليم الاختبار');
      }
      try { localStorage.removeItem(storageKey); } catch { /* ignore */ }
      router.push(`/assessments/${assessmentId}/result?attempt=${attemptId}`);
      router.refresh();
    } catch (err) {
      submittedOnce.current = false;
      setSubmitting(false);
      setErrorMsg(err instanceof Error ? err.message : 'تعذر تسليم الاختبار، تحقق من اتصالك.');
    }
  }, [assessmentId, attemptId, router, storageKey, submitting]);

  // Countdown timer
  useEffect(() => {
    if (!deadlineIso) return;
    const deadlineMs = Date.parse(deadlineIso);
    const interval = setInterval(() => {
      const secs = Math.max(0, Math.floor((deadlineMs - Date.now()) / 1000));
      if (secs <= 0 && !submittedOnce.current) {
        clearInterval(interval);
        void handleSubmit();
      }
    }, 1000);
    return () => clearInterval(interval);
  }, [deadlineIso, handleSubmit]);

  // Online recovery sync
  useEffect(() => {
    const syncAll = () => {
      for (const [qId, val] of Object.entries(answers)) {
        if (val.options.length || val.text.trim()) {
          void persistAnswer(qId, val);
        }
      }
    };
    window.addEventListener('online', syncAll);
    return () => window.removeEventListener('online', syncAll);
  }, [answers, persistAnswer]);

  const updateAnswer = useCallback((questionId: string, nextVal: { options: string[]; text: string }, immediate: boolean) => {
    const updated = { ...answers, [questionId]: nextVal };
    setAnswers(updated);
    try { localStorage.setItem(storageKey, JSON.stringify(updated)); } catch { /* ignore */ }

    const existingTimer = pendingSaves.current.get(questionId);
    if (existingTimer) clearTimeout(existingTimer);

    if (immediate) {
      void persistAnswer(questionId, nextVal);
    } else {
      setSaveState('saving');
      const timer = setTimeout(() => {
        pendingSaves.current.delete(questionId);
        void persistAnswer(questionId, nextVal);
      }, 650);
      pendingSaves.current.set(questionId, timer);
    }
  }, [answers, storageKey, persistAnswer]);

  const isAnswered = (q: ExamQuestion) => {
    const a = answers[q.id];
    if (!a) return false;
    return q.question_type === 'fill_blank' || q.question_type === 'short_answer' || q.question_type === 'essay'
      ? a.text.trim().length > 0
      : a.options.length > 0;
  };

  const answeredCount = questions.filter(isAnswered).length;

  function renderQuestionCard(q: ExamQuestion, idx: number) {
    const val = answers[q.id] ?? { options: [], text: '' };
    const isText = q.question_type === 'fill_blank' || q.question_type === 'short_answer' || q.question_type === 'essay';

    return (
      <section className="edu-panel-card" key={q.id} id={`q-${q.id}`} style={{ display: 'grid', gap: 14 }}>
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
          <span className="edu-badge">السؤال {idx + 1} من {questions.length}</span>
          <span className="edu-badge edu-badge--gold">{q.points} درجة</span>
        </div>
        <h2 style={{ fontSize: 19, lineHeight: 1.75, margin: 0 }}>{q.question_text}</h2>

        {isText ? (
          <label style={{ display: 'grid', gap: 6, fontWeight: 600 }}>
            <span>
              {q.question_type === 'fill_blank'
                ? 'أكمل الفراغ بالكلمة أو العبارة المناسبة'
                : q.question_type === 'essay'
                  ? 'إجابتك المقالية (تصحيح يدوي)'
                  : 'إجابتك القصيرة'}
            </span>
            {q.question_type === 'fill_blank' ? (
              <input
                type="text"
                value={val.text}
                maxLength={500}
                onChange={e => updateAnswer(q.id, { options: [], text: e.target.value }, false)}
                placeholder="اكتب الإجابة هنا..."
                style={{ padding: 12, borderRadius: 10, border: '1px solid var(--line)', background: 'var(--surface-subtle)', color: 'var(--text)' }}
              />
            ) : (
              <textarea
                rows={q.question_type === 'essay' ? 7 : 4}
                value={val.text}
                maxLength={10000}
                onChange={e => updateAnswer(q.id, { options: [], text: e.target.value }, false)}
                placeholder="اكتب إجابتك هنا (يُحفظ تلقائيًا)..."
                style={{ padding: 12, borderRadius: 10, border: '1px solid var(--line)', background: 'var(--surface-subtle)', color: 'var(--text)' }}
              />
            )}
          </label>
        ) : (
          <div style={{ display: 'grid', gap: 10 }}>
            {q.options.map(opt => {
              const checked = val.options.includes(opt.id);
              const isMulti = q.question_type === 'multiple_choice';
              return (
                <label
                  key={opt.id}
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    gap: 12,
                    padding: '12px 15px',
                    borderRadius: 12,
                    border: `1px solid ${checked ? 'var(--gold)' : 'var(--line)'}`,
                    background: checked ? 'color-mix(in srgb, var(--gold) 12%, var(--surface))' : 'var(--surface-subtle)',
                    cursor: 'pointer',
                  }}
                >
                  <input
                    type={isMulti ? 'checkbox' : 'radio'}
                    name={`q_${q.id}`}
                    checked={checked}
                    onChange={() => {
                      const nextOpts = isMulti
                        ? checked
                          ? val.options.filter(id => id !== opt.id)
                          : [...val.options, opt.id]
                        : [opt.id];
                      updateAnswer(q.id, { options: nextOpts, text: '' }, true);
                    }}
                  />
                  <span style={{ lineHeight: 1.7 }}>{opt.option_text}</span>
                </label>
              );
            })}
          </div>
        )}
      </section>
    );
  }

  return (
    <div style={{ display: 'grid', gap: 18 }}>
      {/* Top Status Bar */}
      <div className="edu-panel-card" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 12 }}>
        <div>
          <span className="eyebrow">اختبار قيد التنفيذ</span>
          <h1 style={{ fontSize: 22, margin: '4px 0' }}>{title}</h1>
          <small className="muted">تمت الإجابة على {answeredCount} من {questions.length} سؤال</small>
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: 10, flexWrap: 'wrap' }}>
          <span className="edu-badge" role="status" aria-live="polite">
            {saveState === 'saving' && 'جاري الحفظ...'}
            {saveState === 'saved' && (
              <>
                <Cloud size={14} aria-hidden="true" />
                <span>تم الحفظ تلقائيًا</span>
              </>
            )}
            {saveState === 'offline' && (
              <>
                <CloudOff size={14} aria-hidden="true" />
                <span>حفظ محلي — بانتظار الاتصال</span>
              </>
            )}
            {saveState === 'idle' && 'الحفظ التلقائي مفعل'}
          </span>

          {remaining !== null && (
            <div className={`edu-exam-timer${remaining < 300 ? ' is-urgent' : ''}`}>
              <Clock size={16} aria-hidden="true" />
              <span>{formatSeconds(remaining)}</span>
            </div>
          )}
        </div>
      </div>

      <div className="edu-progress-bar">
        <div
          className="edu-progress-bar__fill"
          style={{ width: `${questions.length ? Math.round((answeredCount / questions.length) * 100) : 0}%` }}
        />
      </div>

      {errorMsg && (
        <p className="auth-error" role="alert">
          <AlertTriangle size={16} style={{ display: 'inline', marginInlineEnd: 6 }} />
          {errorMsg}
        </p>
      )}

      <div className="edu-exam-shell">
        <div style={{ display: 'grid', gap: 16 }}>
          {reviewMode ? (
            <section className="edu-panel-card" style={{ display: 'grid', gap: 14 }}>
              <h2 style={{ margin: 0 }}>مراجعة قبل التسليم النهائي</h2>
              <p className="muted">
                أجبت عن {answeredCount} من {questions.length} سؤال. راجع الأسئلة غير المجابة إن وجدت، ثم اضغط تأكيد التسليم.
              </p>
              <div style={{ display: 'grid', gap: 8 }}>
                {questions.map((q, idx) => {
                  const ok = isAnswered(q);
                  return (
                    <div
                      key={q.id}
                      style={{
                        display: 'flex',
                        justifyContent: 'space-between',
                        alignItems: 'center',
                        padding: '10px 14px',
                        borderRadius: 10,
                        border: '1px solid var(--line)',
                        background: 'var(--surface-subtle)',
                      }}
                    >
                      <span>{idx + 1}. {q.question_text.slice(0, 75)}{q.question_text.length > 75 ? '...' : ''}</span>
                      <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                        <span className={`edu-badge${ok ? ' edu-badge--success' : ''}`}>{ok ? 'تمت الإجابة' : 'لم يُجب'}</span>
                        <button
                          type="button"
                          className="edu-btn edu-btn--outline"
                          onClick={() => {
                            setReviewMode(false);
                            setCurrentIndex(idx);
                          }}
                        >
                          الانتقال
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
              <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap', marginTop: 8 }}>
                <button type="button" className="edu-btn edu-btn--outline" onClick={() => setReviewMode(false)}>
                  العودة للأسئلة
                </button>
                <button type="button" className="edu-btn edu-btn--secondary" disabled={submitting} onClick={() => void handleSubmit()}>
                  <Send size={16} aria-hidden="true" />
                  <span>{submitting ? 'جاري التسليم...' : 'تأكيد وتسليم الاختبار نهائيًا'}</span>
                </button>
              </div>
            </section>
          ) : displayMode === 'all_at_once' ? (
            <>
              {questions.map((q, idx) => renderQuestionCard(q, idx))}
              <div style={{ display: 'flex', justifyContent: 'flex-end' }}>
                <button type="button" className="edu-btn edu-btn--primary" onClick={() => setReviewMode(true)}>
                  <CheckCircle2 size={16} aria-hidden="true" />
                  <span>مراجعة وتسليم الاختبار</span>
                </button>
              </div>
            </>
          ) : (
            <>
              {questions[currentIndex] && renderQuestionCard(questions[currentIndex], currentIndex)}
              <div style={{ display: 'flex', justifyContent: 'space-between', gap: 10, flexWrap: 'wrap' }}>
                <button
                  type="button"
                  className="edu-btn edu-btn--outline"
                  disabled={currentIndex === 0}
                  onClick={() => setCurrentIndex(i => Math.max(0, i - 1))}
                >
                  <ChevronRight size={16} aria-hidden="true" />
                  <span>السؤال السابق</span>
                </button>

                <div style={{ display: 'flex', gap: 10 }}>
                  {currentIndex < questions.length - 1 ? (
                    <button
                      type="button"
                      className="edu-btn edu-btn--primary"
                      onClick={() => setCurrentIndex(i => Math.min(questions.length - 1, i + 1))}
                    >
                      <span>السؤال التالي</span>
                      <ChevronLeft size={16} aria-hidden="true" />
                    </button>
                  ) : (
                    <button type="button" className="edu-btn edu-btn--secondary" onClick={() => setReviewMode(true)}>
                      <CheckCircle2 size={16} aria-hidden="true" />
                      <span>مراجعة وتسليم الاختبار</span>
                    </button>
                  )}
                </div>
              </div>
            </>
          )}
        </div>

        {/* Question Palette Sidebar */}
        <aside className="edu-panel-card" style={{ position: 'sticky', top: 84, display: 'grid', gap: 12 }}>
          <h3 style={{ margin: 0, fontSize: 15 }}>فهرس الأسئلة</h3>
          <div className="edu-exam-palette">
            {questions.map((q, idx) => {
              const answered = isAnswered(q);
              const active = !reviewMode && currentIndex === idx;
              return (
                <button
                  key={q.id}
                  type="button"
                  className={`edu-exam-dot${active ? ' is-active' : answered ? ' is-answered' : ''}`}
                  onClick={() => {
                    setReviewMode(false);
                    setCurrentIndex(idx);
                    if (displayMode === 'all_at_once') {
                      document.getElementById(`q-${q.id}`)?.scrollIntoView({ behavior: 'smooth' });
                    }
                  }}
                >
                  {idx + 1}
                </button>
              );
            })}
          </div>
          <button
            type="button"
            className="edu-btn edu-btn--secondary"
            style={{ width: '100%' }}
            onClick={() => setReviewMode(true)}
          >
            مراجعة الإجابات والتسليم
          </button>
        </aside>
      </div>
    </div>
  );
}
