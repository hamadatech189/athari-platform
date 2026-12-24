import Link from 'next/link';
import { BookOpen, Clock, GraduationCap, Layers, PlayCircle, User } from 'lucide-react';
import { supabase } from '../../lib/supabase';
import { requireAccount } from '../../lib/require-account';
import { asset } from '../../lib/archive';
import { Frame } from '../archive-ui';
import { Art } from '../art';

export const dynamic = 'force-dynamic';

const levelLabels: Record<string, string> = {
  beginner: 'المستوى التمهيدي',
  intermediate: 'المستوى المتوسط',
  advanced: 'المستوى المتقدم',
  all: 'لجميع المستويات',
};

function formatMinutes(minutes: number | null | undefined): string | null {
  if (!minutes || minutes <= 0) return null;
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
  if (h > 0 && m > 0) return `${h} ساعة و${m} دقيقة`;
  if (h > 0) return `${h} ساعة`;
  return `${m} دقيقة`;
}

export default async function Courses({ searchParams }: { searchParams: Promise<Record<string, string | undefined>> }) {
  const query = await searchParams;
  const search = (query.q ?? '').trim().slice(0, 100);
  const selectedLevel = ['beginner','intermediate','advanced','all'].includes(query.level ?? '') ? query.level! : 'all';
  const c = await supabase();
  const user = await requireAccount('/courses');

  const [{ data, error }, { data: enrollments }, { data: sections }, { data: lessons }, { data: progress }] = await Promise.all([
    c
      .from('courses')
      .select('id,title,slug,description,cover_id,access_level,enrollment_open,level,instructor_name,estimated_minutes,is_featured,created_at')
      .eq('status', 'Published')
      .is('deleted_at', null)
      .order('is_featured', { ascending: false })
      .order('display_order')
      .limit(100),
    c.from('course_enrollments').select('course_id,status').eq('user_id', user.id),
    c.from('course_sections').select('id,course_id').limit(1000),
    c.from('course_lessons').select('id,section_id').limit(3000),
    c.from('course_lesson_progress').select('lesson_id,completed').eq('user_id', user.id),
  ]);

  const filteredCourses = (data ?? []).filter(course => {
    const matchesLevel = selectedLevel === 'all' || course.level === selectedLevel;
    const haystack = `${course.title} ${course.description ?? ''} ${course.instructor_name ?? ''}`.toLocaleLowerCase('ar');
    return matchesLevel && (!search || haystack.includes(search.toLocaleLowerCase('ar')));
  });
  const featuredCount = (data ?? []).filter(course => course.is_featured).length;
  const coverMap = new Map<string, string | undefined>();
  await Promise.all(
    filteredCourses.map(async course => {
      if (!course.cover_id) return;
      const a = await asset(course.cover_id).catch(() => null);
      if (a?.mime_type.startsWith('image/')) coverMap.set(course.id, a.url);
    }),
  );

  const enrollmentMap = new Map((enrollments ?? []).map(e => [e.course_id, e.status]));
  const completedSet = new Set((progress ?? []).filter(p => p.completed).map(p => p.lesson_id));

  return (
    <Frame>
      <section className="ath-course-intro">
        <div><span className="eyebrow">تعلم على منهج واضح</span><h1>طريقك إلى العلم خطوة بخطوة</h1><p>اختر المسار المناسب، وتابع وحداتك ودروسك، وارجع إلى تقدمك في أي وقت.</p></div>
        <div className="ath-course-intro-stats"><span><strong>{(data ?? []).length}</strong><small>دورة منشورة</small></span><span><strong>{featuredCount}</strong><small>دورة مميزة</small></span></div>
      </section>
      <div className="c6-intro">
        <div>
          <span className="eyebrow">التعلم المنظم</span>
          <h1>الدورات التعليمية</h1>
          <p className="muted">مسارات تعليمية متدرجة مقسمة إلى وحدات ودروس واختبارات قياس التحصيل.</p>
        </div>
        <Link href="/certificates" className="edu-btn edu-btn--outline">
          <GraduationCap size={16} aria-hidden="true" />
          <span>شهاداتي وإنجازاتي</span>
        </Link>
      </div>

      <form method="get" className="ath-course-filters" role="search">
        <label><span>ابحث في الدورات</span><input type="search" name="q" defaultValue={search} placeholder="اسم الدورة أو المحاضر أو موضوعها..." maxLength={100}/></label>
        <label><span>المستوى</span><select name="level" defaultValue={selectedLevel}><option value="all">كل المستويات</option><option value="beginner">تمهيدي</option><option value="intermediate">متوسط</option><option value="advanced">متقدم</option></select></label>
        <button type="submit">تطبيق البحث</button>
        {(search || selectedLevel !== 'all') && <Link href="/courses">مسح الفلاتر</Link>}
      </form>
      {error ? (
        <p className="notice">تعذر تحميل الدورات. تأكد من تحديث قاعدة البيانات.</p>
      ) : data?.length ? (
        <div className="edu-video-grid">
          {data.map(course => {
            const courseSections = (sections ?? []).filter(s => s.course_id === course.id);
            const sectionIds = new Set(courseSections.map(s => s.id));
            const courseLessons = (lessons ?? []).filter(l => sectionIds.has(l.section_id));
            const doneCount = courseLessons.filter(l => completedSet.has(l.id)).length;
            const totalCount = courseLessons.length;
            const pct = totalCount > 0 ? Math.round((doneCount / totalCount) * 100) : 0;
            const enrollStatus = enrollmentMap.get(course.id);
            const durationText = formatMinutes(course.estimated_minutes);

            return (
              <article className="edu-video-card" key={course.id}>
                <Link href={`/courses/${course.slug}`} className="edu-video-card__thumb">
                  <Art kind="series" src={coverMap.get(course.id)} />
                  {course.is_featured && (
                    <span className="edu-video-card__duration" style={{ background: 'var(--gold)', color: '#101827' }}>
                      دورة مميزة
                    </span>
                  )}
                </Link>
                <div className="edu-video-card__body">
                  <div className="edu-video-card__badges">
                    <span className="edu-badge">{levelLabels[course.level] ?? 'لجميع المستويات'}</span>
                    <span className="edu-badge">
                      {course.access_level === 'enrolled' ? (enrollStatus ? 'ملتحق بالدورة' : 'للمسجلين بالدورة') : 'متاحة للأعضاء'}
                    </span>
                  </div>

                  <h2 className="edu-video-card__title">
                    <Link href={`/courses/${course.slug}`}>{course.title}</Link>
                  </h2>

                  {course.description && <p className="edu-video-card__summary">{course.description}</p>}

                  <div style={{ display: 'flex', flexWrap: 'wrap', gap: 10, fontSize: 12, color: 'var(--muted)' }}>
                    <span style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }}>
                      <User size={13} aria-hidden="true" />
                      {course.instructor_name || 'الشيخ إمام بن علي الأثري'}
                    </span>
                    <span style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }}>
                      <Layers size={13} aria-hidden="true" />
                      {courseSections.length} وحدة · {totalCount} درس
                    </span>
                    {durationText && (
                      <span style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }}>
                        <Clock size={13} aria-hidden="true" />
                        {durationText}
                      </span>
                    )}
                  </div>

                  {(enrollStatus || doneCount > 0) && totalCount > 0 && (
                    <div style={{ display: 'grid', gap: 4, marginTop: 4 }}>
                      <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 12 }}>
                        <span>نسبة الإنجاز</span>
                        <strong>{pct}%</strong>
                      </div>
                      <div className="edu-progress-bar">
                        <div className="edu-progress-bar__fill" style={{ width: `${pct}%` }} />
                      </div>
                    </div>
                  )}

                  <div className="edu-video-card__foot">
                    <span>{new Date(course.created_at).toLocaleDateString('ar-EG')}</span>
                    <Link className="edu-btn edu-btn--primary" href={`/courses/${course.slug}`}>
                      {enrollStatus || course.access_level === 'account' ? (
                        <>
                          <PlayCircle size={15} aria-hidden="true" />
                          <span>{doneCount > 0 ? 'استكمال الدراسة' : 'بدء الدراسة'}</span>
                        </>
                      ) : (
                        <>
                          <BookOpen size={15} aria-hidden="true" />
                          <span>عرض والالتحاق</span>
                        </>
                      )}
                    </Link>
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      ) : (
        <p className="notice">لا توجد دورات تطابق البحث الحالي أو لا توجد دورات منشورة.</p>
      )}
    </Frame>
  );
}
