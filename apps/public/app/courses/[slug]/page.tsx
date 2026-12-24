import { notFound } from 'next/navigation';
import Link from 'next/link';
import { Award, CheckCircle2, ClipboardCheck, Clock, FileText, GraduationCap, Lock, PlayCircle, Star, User } from 'lucide-react';
import { supabase } from '../../../lib/supabase';
import { requireAccount } from '../../../lib/require-account';
import { asset } from '../../../lib/archive';
import { r2Read } from '../../../lib/r2-sign.mjs';
import { Frame } from '../../archive-ui';
import { VideoPlayer, YouTubePlayer, AudioPlayer } from '../../players';
import { LessonNotesWidget } from '../../lesson-extras';
import { enrollCourse, markLessonComplete, requestCertificate, submitCourseEvaluation } from '../../course-actions';

export const dynamic = 'force-dynamic';

type AssetInfo = {
  provider: string;
  bucket: string;
  object_path: string;
  mime_type: string;
};

const levelLabels: Record<string, string> = {
  beginner: 'المستوى التمهيدي',
  intermediate: 'المستوى المتوسط',
  advanced: 'المستوى المتقدم',
  all: 'لجميع المستويات',
};

function extractYoutubeId(rawUrl: string): string | null {
  try {
    const u = new URL(rawUrl);
    if (!['youtube.com', 'www.youtube.com', 'm.youtube.com', 'youtu.be', 'www.youtube-nocookie.com'].includes(u.hostname)) {
      return null;
    }
    const id = u.hostname.includes('youtu.be')
      ? u.pathname.slice(1)
      : u.searchParams.get('v') || u.pathname.split('/').filter(Boolean).pop() || '';
    return /^[A-Za-z0-9_-]{11}$/.test(id) ? id : null;
  } catch {
    return null;
  }
}

export default async function CourseDetail({
  params,
  searchParams,
}: {
  params: Promise<{ slug: string }>;
  searchParams: Promise<Record<string, string | undefined>>;
}) {
  const { slug } = await params;
  const q = await searchParams;
  const c = await supabase();
  const user = await requireAccount('/courses');

  const { data: course, error } = await c
    .from('courses')
    .select('id,title,slug,description,cover_id,access_level,enrollment_open,objectives,level,instructor_name,estimated_minutes,certificate_enabled,pass_required_for_certificate,created_at')
    .eq('slug', slug)
    .eq('status', 'Published')
    .is('deleted_at', null)
    .maybeSingle();
  if (error || !course) notFound();

  const [{ data: enrollment }, { data: sections }, { data: courseAssessments }, { data: existingCert }, { data: existingEval }, coverAsset] = await Promise.all([
    c.from('course_enrollments').select('id,status,last_lesson_id').eq('course_id', course.id).eq('user_id', user.id).maybeSingle(),
    c.from('course_sections').select('id,title,description,display_order,assessment_id').eq('course_id', course.id).order('display_order'),
    c.from('assessments').select('id,title,course_section_id,is_final_exam,duration_minutes,pass_mark').eq('course_id', course.id).eq('status', 'Published'),
    c.from('course_certificates').select('id,certificate_code,issued_at').eq('course_id', course.id).eq('user_id', user.id).maybeSingle(),
    c.from('course_evaluations').select('rating,clarity_rating,benefit_rating,feedback').eq('course_id', course.id).eq('user_id', user.id).maybeSingle(),
    asset(course.cover_id).catch(() => null),
  ]);

  const enrolled = enrollment?.status === 'active' || enrollment?.status === 'completed' || course.access_level === 'account';
  const sectionIds = (sections ?? []).map(x => x.id);

  const [{ data: lessons, error: lessonError }, { data: progress }] = await Promise.all([
    sectionIds.length
      ? c
          .from('course_lessons')
          .select('id,section_id,title,description,content_id,asset_id,attachment_id,body,lesson_type,external_video_url,duration_seconds,is_preview,display_order')
          .in('section_id', sectionIds)
          .order('display_order')
      : { data: [], error: null },
    c.from('course_lesson_progress').select('lesson_id,completed,position_seconds').eq('user_id', user.id),
  ]);

  const allLessons = lessons ?? [];
  const assetIds = [
    ...new Set(
      allLessons.flatMap(x => [x.asset_id, x.attachment_id]).filter((x): x is string => Boolean(x)),
    ),
  ];

  const assetResults = await Promise.all(
    assetIds.map(async assetId => {
      const { data: assetData, error: assetErr } = await c.rpc('archive_asset', { asset: assetId }).maybeSingle();
      const row = assetData as AssetInfo | null;
      if (assetErr || !row) return [assetId, null] as const;
      let url: string | null = null;
      if (row.provider === 'youtube') url = `https://www.youtube.com/embed/${row.object_path}`;
      else if (row.provider === 'r2') url = r2Read(row.bucket, row.object_path);
      else if (row.provider === 'supabase') {
        const signed = await c.storage.from(row.bucket).createSignedUrl(row.object_path, 3600);
        url = signed.error ? null : signed.data.signedUrl;
      }
      return [assetId, { url, mime: row.mime_type, provider: row.provider, objectPath: row.object_path }] as const;
    }),
  );
  const assetMap = new Map(assetResults);

  const completed = new Set((progress ?? []).filter(x => x.completed).map(x => x.lesson_id));
  const total = allLessons.length;
  const done = allLessons.filter(l => completed.has(l.id)).length;
  const pct = total > 0 ? Math.round((done / total) * 100) : 0;

  const activeLesson =
    allLessons.find(l => l.id === q.lesson) ??
    allLessons.find(l => l.id === enrollment?.last_lesson_id) ??
    allLessons[0] ??
    null;

  const finalExam = (courseAssessments ?? []).find(a => a.is_final_exam);
  const objectives = Array.isArray(course.objectives) ? (course.objectives as string[]).filter(Boolean) : [];

  return (
    <Frame>
      <div style={{ marginBottom: 14 }}>
        <Link href="/courses" className="edu-badge">العودة إلى الدورات التعليمية</Link>
      </div>

      <section className="edu-course-hero">
        <div style={{ display: 'grid', gap: 12, alignContent: 'start' }}>
          <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8 }}>
            <span className="edu-badge">{levelLabels[course.level] ?? 'لجميع المستويات'}</span>
            <span className="edu-badge">{(sections ?? []).length} وحدة</span>
            <span className="edu-badge">{total} درس</span>
            {course.estimated_minutes && (
              <span className="edu-badge">
                <Clock size={13} aria-hidden="true" />
                <span>{course.estimated_minutes} دقيقة تقديرية</span>
              </span>
            )}
          </div>
          <h1 style={{ fontSize: 'clamp(24px, 3.2vw, 34px)' }}>{course.title}</h1>
          <p className="muted" style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
            <User size={15} aria-hidden="true" />
            <span>المحاضر: {course.instructor_name || 'الشيخ إمام بن علي الأثري'}</span>
            <span>· أضيفت في {new Date(course.created_at).toLocaleDateString('ar-EG')}</span>
          </p>
          {course.description && <p className="archive-prose" style={{ margin: 0 }}>{course.description}</p>}

          {objectives.length > 0 && (
            <div style={{ marginTop: 6 }}>
              <h2 style={{ fontSize: 16, marginBottom: 8 }}>أهداف الدورة</h2>
              <ul style={{ margin: 0, paddingInlineStart: 20, display: 'grid', gap: 5 }}>
                {objectives.map((obj, idx) => <li key={idx}>{obj}</li>)}
              </ul>
            </div>
          )}
        </div>

        <div style={{ display: 'grid', gap: 14, alignContent: 'start' }}>
          {coverAsset?.mime_type.startsWith('image/') && (
            <div
              className="archive-cover"
              role="img"
              aria-label={`غلاف ${course.title}`}
              style={{ margin: 0, maxWidth: '100%', backgroundImage: `url(${JSON.stringify(coverAsset.url)})` }}
            />
          )}

          {enrolled ? (
            <div className="edu-panel-card" style={{ display: 'grid', gap: 10 }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <strong>نسبة إنجازك</strong>
                <span className="edu-badge edu-badge--success">{pct}%</span>
              </div>
              <div className="edu-progress-bar">
                <div className="edu-progress-bar__fill" style={{ width: `${pct}%` }} />
              </div>
              <small className="muted">{done} من {total} درس مكتمل</small>
              {activeLesson && (
                <a href="#course-player" className="edu-btn edu-btn--primary">
                  <PlayCircle size={16} aria-hidden="true" />
                  <span>{enrollment?.last_lesson_id ? 'استكمال الدورة من حيث توقفت' : 'بدء الدراسة'}</span>
                </a>
              )}
            </div>
          ) : (
            <div className="edu-panel-card" style={{ display: 'grid', gap: 10 }}>
              <strong>الالتحاق بالدورة</strong>
              <p className="muted" style={{ fontSize: 13 }}>سجّل مجانًا لفتح جميع الوحدات والاختبارات ومتابعة تقدمك.</p>
              {course.enrollment_open ? (
                <form action={enrollCourse}>
                  <input type="hidden" name="course_id" value={course.id} />
                  <input type="hidden" name="slug" value={slug} />
                  <button type="submit" className="edu-btn edu-btn--secondary" style={{ width: '100%' }}>
                    الالتحاق بالدورة الآن
                  </button>
                </form>
              ) : (
                <p className="notice" style={{ margin: 0 }}>التسجيل في هذه الدورة مغلق حاليًا من الإدارة.</p>
              )}
            </div>
          )}
        </div>
      </section>

      {q.enrolled && <p className="notice" role="status">تم تسجيلك في الدورة بنجاح، يمكنك بدء الدراسة الآن.</p>}
      {q.completed && <p className="notice" role="status">تم تسجيل إكمال الدرس وتحديث نسبة إنجازك.</p>}
      {q.evaluated && <p className="notice" role="status">شكرًا لك، تم حفظ تقييمك للدورة.</p>}
      {q.error && (
        <p className="auth-error" role="alert">
          {q.error === 'certificate'
            ? 'تعذر إصدار الشهادة: تأكد من إتمام جميع الدروس واجتياز الاختبار النهائي إن وجد.'
            : 'تعذر تنفيذ العملية. تحقق من تسجيلك وصلاحياتك.'}
        </p>
      )}

      {lessonError && <p className="notice">بعض الدروس مقيدة بالالتحاق بالدورة أو المعاينة المجانية فقط.</p>}

      {activeLesson && (enrolled || activeLesson.is_preview) && (
        <section id="course-player" className="edu-watch-layout" style={{ marginBottom: 28 }}>
          <div className="edu-watch-primary">
            <div className="edu-watch-stage">
              {(() => {
                const ytId = activeLesson.external_video_url ? extractYoutubeId(activeLesson.external_video_url) : null;
                const mediaAsset = activeLesson.asset_id ? assetMap.get(activeLesson.asset_id) : null;

                if (ytId) {
                  return <YouTubePlayer id={ytId} title={activeLesson.title} contentId={activeLesson.content_id ?? undefined} />;
                }
                if (mediaAsset?.provider === 'youtube') {
                  return <YouTubePlayer id={mediaAsset.objectPath} title={activeLesson.title} contentId={activeLesson.content_id ?? undefined} />;
                }
                if (mediaAsset?.url && mediaAsset.mime.startsWith('video/')) {
                  return <VideoPlayer src={mediaAsset.url} id={activeLesson.content_id ?? activeLesson.id} />;
                }
                if (mediaAsset?.url && mediaAsset.mime.startsWith('audio/')) {
                  return <div style={{ padding: 20, background: 'var(--surface)' }}><AudioPlayer src={mediaAsset.url} /></div>;
                }
                if (activeLesson.body) {
                  return <div style={{ padding: 24, background: 'var(--surface)' }} className="archive-prose">{activeLesson.body}</div>;
                }
                if (activeLesson.content_id) {
                  return (
                    <div style={{ padding: 24, background: 'var(--surface)' }}>
                      <Link href={`/video/~${activeLesson.content_id}`} className="edu-btn edu-btn--primary">فتح الدرس في المشغل المستقل</Link>
                    </div>
                  );
                }
                return <p className="notice" style={{ margin: 20 }}>محتوى الدرس جاهز في المرفقات أو النص.</p>;
              })()}
            </div>

            <div className="edu-watch-meta">
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', flexWrap: 'wrap', gap: 10 }}>
                <h2 style={{ margin: 0 }}>{activeLesson.title}</h2>
                {completed.has(activeLesson.id) ? (
                  <span className="edu-badge edu-badge--success">
                    <CheckCircle2 size={14} aria-hidden="true" />
                    <span>درس مكتمل</span>
                  </span>
                ) : (
                  enrolled && (
                    <form action={markLessonComplete}>
                      <input type="hidden" name="lesson_id" value={activeLesson.id} />
                      <input type="hidden" name="slug" value={slug} />
                      <input type="hidden" name="position_seconds" value={activeLesson.duration_seconds ?? 0} />
                      <button type="submit" className="edu-btn edu-btn--secondary">تحديد الدرس كمكتمل ✓</button>
                    </form>
                  )
                )}
              </div>
              {activeLesson.description && <p className="archive-prose" style={{ margin: 0 }}>{activeLesson.description}</p>}
              {activeLesson.attachment_id && assetMap.get(activeLesson.attachment_id)?.url && (
                <div>
                  <a
                    href={assetMap.get(activeLesson.attachment_id)!.url!}
                    target="_blank"
                    rel="noreferrer"
                    className="edu-btn edu-btn--outline"
                  >
                    <FileText size={16} aria-hidden="true" />
                    <span>فتح / تحميل ملف المرفق (PDF)</span>
                  </a>
                </div>
              )}
            </div>

            {enrolled && <LessonNotesWidget courseLessonId={activeLesson.id} />}
          </div>

          <aside className="edu-playlist" aria-label="وحدات ودروس الدورة">
            <div className="edu-playlist__head">
              <h2>منهج الدورة</h2>
              <small className="muted">{done} / {total} درس مكتمل</small>
            </div>
            <div style={{ padding: 10, maxHeight: 620, overflowY: 'auto', display: 'grid', gap: 10 }}>
              {(sections ?? []).map((section, sIdx) => {
                const sectionLessons = allLessons.filter(l => l.section_id === section.id);
                const sectionDone = sectionLessons.filter(l => completed.has(l.id)).length;
                const sectionPercent = sectionLessons.length ? Math.round(sectionDone / sectionLessons.length * 100) : 0;
                const unitExam = (courseAssessments ?? []).find(a => a.id === section.assessment_id || a.course_section_id === section.id);
                return (
                  <div key={section.id} style={{ border: '1px solid var(--line)', borderRadius: 12, overflow: 'hidden' }}>
                    <div className="ath-course-unit-heading">
                      <div><strong>الوحدة {sIdx + 1}: {section.title}</strong><small>{sectionDone} من {sectionLessons.length} درس · {sectionPercent}%</small></div>
                      <div className="ath-course-unit-track" role="progressbar" aria-label={`إنجاز الوحدة ${section.title}`} aria-valuemin={0} aria-valuemax={100} aria-valuenow={sectionPercent}><span style={{width:`${sectionPercent}%`}}/></div>
                    </div>
                    <ul className="edu-playlist__list" style={{ maxHeight: 'none', padding: 6 }}>
                      {sectionLessons.map((lesson, lIdx) => {
                        const isDone = completed.has(lesson.id);
                        const isCurrent = activeLesson?.id === lesson.id;
                        const canOpen = enrolled || lesson.is_preview;
                        return (
                          <li key={lesson.id}>
                            {canOpen ? (
                              <Link
                                href={`/courses/${slug}?lesson=${lesson.id}#course-player`}
                                className={`edu-playlist__item${isCurrent ? ' is-current' : ''}${isDone ? ' is-completed' : ''}`}
                              >
                                <span className="edu-playlist__num">{isDone ? <CheckCircle2 size={14} /> : lIdx + 1}</span>
                                <span style={{ flex: 1, minWidth: 0 }}>{lesson.title}</span>
                                {lesson.is_preview && !enrolled && <span className="edu-badge">معاينة</span>}
                              </Link>
                            ) : (
                              <div className="edu-playlist__item" style={{ opacity: .6 }}>
                                <span className="edu-playlist__num"><Lock size={13} /></span>
                                <span style={{ flex: 1, minWidth: 0 }}>{lesson.title}</span>
                              </div>
                            )}
                          </li>
                        );
                      })}
                      {unitExam && enrolled && (
                        <li>
                          <Link href={`/assessments/${unitExam.id}`} className="edu-playlist__item" style={{ color: 'var(--accent-text)', fontWeight: 700 }}>
                            <span className="edu-playlist__num"><ClipboardCheck size={14} /></span>
                            <span>اختبار الوحدة: {unitExam.title}</span>
                          </Link>
                        </li>
                      )}
                    </ul>
                  </div>
                );
              })}

              {finalExam && enrolled && (
                <Link href={`/assessments/${finalExam.id}`} className="edu-btn edu-btn--primary" style={{ width: '100%' }}>
                  <ClipboardCheck size={16} aria-hidden="true" />
                  <span>الاختبار النهائي للدورة</span>
                </Link>
              )}
            </div>
          </aside>
        </section>
      )}

      {/* Units Overview List */}
      <section style={{ marginBottom: 28 }}>
        <h2 style={{ marginBottom: 14 }}>محتوى الوحدات الدراسية</h2>
        {(sections ?? []).map((section, idx) => {
          const sectionLessons = allLessons.filter(l => l.section_id === section.id);
          const unitExam = (courseAssessments ?? []).find(a => a.id === section.assessment_id || a.course_section_id === section.id);
          return (
            <details className="edu-unit-card" key={section.id} open={idx === 0}>
              <summary className="edu-unit-card__head">
                <span>الوحدة {idx + 1}: {section.title}</span>
                <span className="edu-badge">{sectionLessons.length} درس</span>
              </summary>
              {section.description && <p className="muted" style={{ padding: '10px 18px 0', fontSize: 13 }}>{section.description}</p>}
              <div>
                {sectionLessons.map(lesson => {
                  const isDone = completed.has(lesson.id);
                  const canOpen = enrolled || lesson.is_preview;
                  return (
                    <div className="edu-lesson-row" key={lesson.id}>
                      <div>
                        <strong>{lesson.title}</strong>
                        {lesson.description && <p className="muted" style={{ fontSize: 13 }}>{lesson.description}</p>}
                      </div>
                      <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                        {isDone && <span className="edu-badge edu-badge--success">مكتمل</span>}
                        {canOpen ? (
                          <Link href={`/courses/${slug}?lesson=${lesson.id}#course-player`} className="edu-btn edu-btn--outline">مشاهدة</Link>
                        ) : (
                          <span className="edu-badge"><Lock size={12} /> للملتحقين</span>
                        )}
                      </div>
                    </div>
                  );
                })}
                {unitExam && (
                  <div className="edu-lesson-row" style={{ background: 'var(--surface-subtle)' }}>
                    <strong>اختبار الوحدة: {unitExam.title}</strong>
                    {enrolled ? (
                      <Link href={`/assessments/${unitExam.id}`} className="edu-btn edu-btn--primary">دخول الاختبار</Link>
                    ) : (
                      <span className="edu-badge">بعد الالتحاق</span>
                    )}
                  </div>
                )}
              </div>
            </details>
          );
        })}
      </section>

      {/* Completion Certificate & Evaluation Survey */}
      {enrolled && (
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(min(320px, 100%), 1fr))', gap: 18 }}>
          {course.certificate_enabled && (
            <section className="edu-panel-card" style={{ display: 'grid', gap: 10 }}>
              <h2 style={{ display: 'flex', alignItems: 'center', gap: 8, margin: 0 }}>
                <Award size={20} aria-hidden="true" />
                <span>شهادة إتمام الدورة</span>
              </h2>
              <p className="muted" style={{ fontSize: 13 }}>
                تُصدر هذه الشهادة تلقائيًا عند إكمال جميع دروس الدورة{course.pass_required_for_certificate && finalExam ? ' واجتياز الاختبار النهائي' : ''}. وهي شهادة إتمام تعليمية إلكترونية وليست إجازة علمية.
              </p>
              {existingCert ? (
                <div style={{ display: 'flex', flexWrap: 'wrap', gap: 10, alignItems: 'center' }}>
                  <span className="edu-badge edu-badge--success">صادرة برقم: {existingCert.certificate_code}</span>
                  <Link href={`/certificates?issued=${existingCert.id}`} className="edu-btn edu-btn--primary">
                    <GraduationCap size={16} aria-hidden="true" />
                    <span>عرض وطباعة الشهادة</span>
                  </Link>
                </div>
              ) : (
                <form action={requestCertificate}>
                  <input type="hidden" name="course_id" value={course.id} />
                  <input type="hidden" name="slug" value={slug} />
                  <button type="submit" className="edu-btn edu-btn--secondary" disabled={total === 0 || done < total}>
                    {done < total ? `أكمل الدروس المتبقية (${done}/${total})` : 'إصدار شهادة الإتمام'}
                  </button>
                </form>
              )}
            </section>
          )}

          <section className="edu-panel-card" style={{ display: 'grid', gap: 10 }}>
            <h2 style={{ display: 'flex', alignItems: 'center', gap: 8, margin: 0 }}>
              <Star size={20} aria-hidden="true" />
              <span>تقييم الدورة العلمية</span>
            </h2>
            <form action={submitCourseEvaluation} className="auth-form" style={{ marginTop: 4 }}>
              <input type="hidden" name="course_id" value={course.id} />
              <input type="hidden" name="slug" value={slug} />
              <div className="profile-fields-grid">
                <label>
                  التقييم العام (من 5)
                  <select name="rating" defaultValue={String(existingEval?.rating ?? 5)}>
                    <option value="5">5 — ممتاز</option>
                    <option value="4">4 — جيد جدًا</option>
                    <option value="3">3 — جيد</option>
                    <option value="2">2 — مقبول</option>
                    <option value="1">1 — يحتاج تحسين</option>
                  </select>
                </label>
                <label>
                  وضوح الشرح والتنظيم
                  <select name="clarity_rating" defaultValue={String(existingEval?.clarity_rating ?? 5)}>
                    <option value="5">5 — ممتاز</option>
                    <option value="4">4 — جيد جدًا</option>
                    <option value="3">3 — جيد</option>
                    <option value="2">2 — مقبول</option>
                    <option value="1">1 — ضعيف</option>
                  </select>
                </label>
              </div>
              <label>
                ملاحظاتك ومقترحاتك
                <textarea name="feedback" rows={3} maxLength={2000} defaultValue={existingEval?.feedback ?? ''} placeholder="شاركنا رأيك لتطوير المادة التعليمية..." />
              </label>
              <button type="submit" className="edu-btn edu-btn--primary">حفظ التقييم</button>
            </form>
          </section>
        </div>
      )}
    </Frame>
  );
}
