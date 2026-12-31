import {headers} from 'next/headers';
export const dynamic = 'force-dynamic';

import Link from 'next/link';
import { cache } from 'react';
import { notFound } from 'next/navigation';
import { CheckCircle2, Layers, Pin, PlayCircle } from 'lucide-react';
import { publicMetadata, noIndex } from '../../../lib/seo';
import { archive, asset, list, sections, validSection, href, type Entry } from '../../../lib/archive';
import { Frame, Cards } from '../../archive-ui';
import { AudioPlayer, VideoPlayer, Transcript, ShareButton, PrintButton, YouTubePlayer } from '../../players';
import { BookReader } from '../../book-reader';
import { TrackButtons, FavoriteButton, SeriesQueueButton } from '../../experience-client';
import { Engagement } from '../../engagement';
import { fatwaArticle } from '../../../lib/fatwa-seo';
import { ContentCommentsWidget, LessonNotesWidget, ReportIssueButton } from '../../lesson-extras';
import { ReadingModeText } from '../../reading-mode';

type ArchiveDetail = {
  id: string;
  kind: string;
  title: string;
  slug: string;
  summary: string | null;
  description: string | null;
  speaker: string | null;
  category_id: string | null;
  cover_id: string | null;
  allow_download: boolean;
  published_at: string | null;
};

type TimedSegment = { start_seconds: number; text: string };
const kinds = {
  audio: 'audio',
  video: 'video',
  books: 'book',
  transcripts: 'transcript',
  articles: 'article',
  clips: 'clip',
  fatwas: 'fatwa',
} as const;

const readSeries = cache(async (slug: string) => {
  const c = await archive();
  return c.from('scientific_series').select('*').eq('slug', slug).eq('status', 'Published').is('deleted_at', null).maybeSingle();
});

const readDetail = cache(async (kind: string, slug: string) => {
  const c = await archive();
  return c.rpc('archive_detail_lookup', { p_kind: kind, p_key: slug }).maybeSingle().overrideTypes<ArchiveDetail | null, { merge: false }>();
});

const readFatwa = cache(async (id: string) => {
  const c = await archive();
  return c.from('fatwas').select('*').eq('content_id', id).maybeSingle();
});

export async function generateMetadata({ params }: { params: Promise<{ section: string; slug: string }> }) {
  const { section, slug: raw } = await params;
  let slug = raw;
  try {
    if (raw.includes('%')) slug = decodeURIComponent(raw);
  } catch {
    return noIndex;
  }
  if (!validSection(section)) return noIndex;
  if (section === 'series') {
    const { data, error } = await readSeries(slug);
    return !error && data ? publicMetadata(`/series/${encodeURIComponent(data.slug)}`, data.title, data.description) : noIndex;
  }
  const { data, error } = await readDetail(kinds[section], slug);
  if (error || !data) return noIndex;
  if (section === 'fatwas') {
    const f = await readFatwa(data.id);
    if (f.error || !f.data) return noIndex;
    return publicMetadata(`/fatwas/~${data.id}`, f.data.question.slice(0, 160), data.summary?.trim() || f.data.answer);
  }
  return publicMetadata(`/${section}/~${data.id}`, data.title, data.summary || data.description);
}

export default async function Page({ params }: { params: Promise<{ section: string; slug: string }> }) {
  const { section, slug: rawSlug } = await params;
  let slug = rawSlug;
  try {
    if (rawSlug.includes('%')) slug = decodeURIComponent(rawSlug);
  } catch {
    notFound();
  }
  if (!validSection(section)) notFound();
  const c = await archive();
  const {data:{user}}=await c.auth.getUser();

  if (section === 'series') {
    const { data: s, error } = await readSeries(slug);
    if (error) throw new Error('تعذر قراءة السلسلة');
    if (!s) notFound();
    const seriesCover = await asset(s.cover_id).catch(() => null);
    const { data: episodes, error: e } = await c.from('series_episodes').select('id,position,title').eq('series_id', s.id).order('position');
    if (e) throw new Error('تعذر قراءة الحلقات');
    const firstEpisode = episodes[0];
    return (
      <Frame>
        <nav aria-label="مسار التنقل" className="archive-breadcrumbs">
          <Link href="/series">السلاسل العلمية</Link>
          <span aria-hidden="true"> / </span>
          <span aria-current="page">{s.title}</span>
        </nav>
        <header className="series-detail-header">
          {seriesCover?.mime_type.startsWith('image/') && (
            <div className="archive-cover" role="img" aria-label={`غلاف ${s.title}`} style={{ backgroundImage: `url(${JSON.stringify(seriesCover.url)})` }} />
          )}
          <div className="series-detail-copy">
            <p className="muted">سلسلة علمية</p>
            <h1>{s.title}</h1>
            {s.speaker && <p className="muted">تقديم: {s.speaker}</p>}
            {s.description && <p className="archive-prose">{s.description}</p>}
            <p className="muted">{episodes.length} {episodes.length === 1 ? 'حلقة' : 'حلقة'}</p>
            {firstEpisode && (
              <p><Link className="archive-link" href={`/series/${encodeURIComponent(slug)}/${firstEpisode.position}`}>ابدأ من الحلقة الأولى</Link></p>
            )}
            <SeriesQueueButton id={s.id} />
          </div>
        </header>
        <section aria-labelledby="series-episodes-title" className="series-episodes-section">
          <h2 id="series-episodes-title">محتويات السلسلة ({episodes.length})</h2>
          {episodes.length ? (
            <ol className="archive-episodes">
              {episodes.map((ep, index) => (
                <li key={ep.id}>
                  <span className="muted" aria-label={`الحلقة ${index + 1}`}>{String(index + 1).padStart(2, '0')}</span>
                  <Link href={`/series/${encodeURIComponent(slug)}/${ep.position}`}>
                    {ep.title}
                  </Link>
                </li>
              ))}
            </ol>
          ) : (
            <p className="notice">لم تُضف حلقات لهذه السلسلة بعد.</p>
          )}
        </section>
      </Frame>
    );
  }

  const kind = kinds[section];
  const { data: item, error } = await readDetail(kind, slug);
  if (error) {
    console.error('ARCHIVE_DETAIL_ERROR',{section,code:error.code});
    throw new Error('تعذر قراءة المادة');
  }
  if (!item) notFound();

  const table = {
    audio: 'audio_lessons',
    video: 'video_lessons',
    book: 'books',
    transcript: 'transcripts',
    article: 'articles',
    clip: 'daawa_clips',
    fatwa: 'fatwas',
  }[kind];

  const [{ data: d, error: de }, { data: itemMeta }] = await Promise.all([
    c.from(table).select('*').eq('content_id', item.id).maybeSingle(),
    c.from('content_items').select('comments_enabled,is_featured').eq('id', item.id).maybeSingle(),
  ]);
  if (de) throw new Error('تعذر قراءة التفاصيل');

  const [cover, media, subtitleAsset, transcriptPdf, transcriptAudio] = await Promise.all([
    asset(item.cover_id),
    kind === 'transcript' || kind === 'article' ? Promise.resolve(null) : asset(d?.asset_id ?? d?.attachment_id ?? null),
    kind === 'video' && d?.subtitle_asset_id ? asset(d.subtitle_asset_id) : Promise.resolve(null),
    kind === 'transcript' ? asset(d?.pdf_asset_id ?? null) : Promise.resolve(null),
    kind === 'transcript' ? asset(d?.audio_asset_id ?? null) : Promise.resolve(null),
  ]);

  const related = await c
    .from('content_items')
    .select('id,kind,title,slug,summary,published_at')
    .eq('kind', kind)
    .eq('status', 'Published')
    .is('deleted_at', null)
    .neq('id', item.id)
    .or('published_at.is.null,published_at.lte.now')
    .order('published_at', { ascending: false })
    .limit(3);
  if (related.error) throw new Error('تعذر قراءة المواد ذات الصلة');

  let relatedRows = (related.data ?? []) as Entry[];
  if (kind === 'book') {
    const relations = await c
      .from('content_relations')
      .select('related_content_id,display_order')
      .eq('content_id', item.id)
      .order('display_order')
      .limit(30);
    if (relations.error) throw new Error('تعذر قراءة المواد المرتبطة بالكتاب');
    const ids = (relations.data ?? []).map(row => row.related_content_id);
    if (ids.length) {
      const selected = await c
        .from('content_items')
        .select('id,kind,title,slug,summary,published_at')
        .in('id', ids)
        .eq('status', 'Published')
        .is('deleted_at', null)
        .or('published_at.is.null,published_at.lte.now');
      if (selected.error) throw new Error('تعذر قراءة المواد المرتبطة بالكتاب');
      const byId = new Map(((selected.data ?? []) as Entry[]).map(row => [row.id, row]));
      relatedRows = ids.flatMap(id => (byId.has(id) ? [byId.get(id)!] : []));
    }
  }

  const fatwaRelated =
    kind === 'fatwa' && d
      ? await list('fatwa', { q: String(d.question ?? item.title).slice(0, 200), sort: 'relevance' }, 5).catch(() => null)
      : null;
  if (fatwaRelated) relatedRows = fatwaRelated.rows.filter(x => x.id !== item.id).slice(0, 3);

  const [category, relatedLesson, relatedSeries, relatedEpisode] = await Promise.all([
    item.category_id ? c.from('categories').select('id,name,parent_id').eq('id', item.category_id).maybeSingle() : Promise.resolve(null),
    kind === 'transcript' && d?.related_content_id
      ? c.from('content_items').select('id,kind,title,slug,summary,published_at').eq('id', d.related_content_id).eq('status', 'Published').is('deleted_at', null).maybeSingle()
      : Promise.resolve(null),
    kind === 'transcript' && d?.related_series_id
      ? c.from('scientific_series').select('id,title,slug').eq('id', d.related_series_id).eq('status', 'Published').is('deleted_at', null).maybeSingle()
      : Promise.resolve(null),
    kind === 'transcript' && d?.related_episode_id
      ? c.from('series_episodes').select('position,title').eq('id', d.related_episode_id).maybeSingle()
      : Promise.resolve(null),
  ]);

  const timedSegments = Array.isArray(d?.timed_segments) ? (d.timed_segments as TimedSegment[]) : [];
  const commentsEnabled = itemMeta?.comments_enabled !== false;

  // Dedicated Video / Clip Watch Page with Series Playlist Sidebar
  if (kind === 'video' || kind === 'clip') {
    type PlaylistEntry = {
      episodeId: string;
      position: number;
      episodeTitle: string;
      contentId: string;
      contentTitle: string;
      contentKind: string;
      completed: boolean;
    };
    let seriesInfo: { id: string; title: string; slug: string } | null = null;
    const playlist: PlaylistEntry[] = [];

    const { data: epMatch } = await c
      .from('episode_content')
      .select('episode_id,series_episodes!inner(id,series_id,position,scientific_series!inner(id,title,slug,status))')
      .eq('content_id', item.id)
      .limit(1)
      .maybeSingle();

    const matchedEpisode = epMatch?.series_episodes as unknown as {
      id: string;
      series_id: string;
      scientific_series?: { id: string; title: string; slug: string; status: string } | null;
    } | null;

    if (matchedEpisode?.scientific_series?.status === 'Published') {
      seriesInfo = matchedEpisode.scientific_series;
      const { data: allEps } = await c
        .from('series_episodes')
        .select('id,position,title,episode_content(content_items!inner(id,title,kind,status,deleted_at))')
        .eq('series_id', seriesInfo.id)
        .order('position')
        .limit(200);

      const contentIds: string[] = [];
      for (const ep of allEps ?? []) {
        const links = Array.isArray(ep.episode_content) ? ep.episode_content : [];
        for (const l of links) {
          const ci = l.content_items as unknown as { id: string; status: string; deleted_at: string | null } | null;
          if (ci && ci.status === 'Published' && !ci.deleted_at) contentIds.push(ci.id);
        }
      }

      const { data: progressRows } = user && contentIds.length
        ? await c.from('media_progress').select('content_id,position_seconds,duration_seconds').eq('user_id', user.id).in('content_id', contentIds)
        : { data: [] };
      const progressMap = new Map((progressRows ?? []).map(p => [p.content_id, p]));

      for (const ep of allEps ?? []) {
        const links = Array.isArray(ep.episode_content) ? ep.episode_content : [];
        for (const l of links) {
          const ci = l.content_items as unknown as { id: string; title: string; kind: string; status: string; deleted_at: string | null } | null;
          if (!ci || ci.status !== 'Published' || ci.deleted_at) continue;
          const prog = progressMap.get(ci.id);
          const completed = Boolean(
            prog &&
              ((prog.duration_seconds && prog.position_seconds >= Number(prog.duration_seconds) * 0.85) ||
                (prog.position_seconds === 0 && prog.duration_seconds && Number(prog.duration_seconds) > 0)),
          );
          playlist.push({
            episodeId: ep.id,
            position: ep.position,
            episodeTitle: ep.title,
            contentId: ci.id,
            contentTitle: ci.title,
            contentKind: ci.kind,
            completed,
          });
        }
      }
    }

    return (
      <Frame>
        <Engagement kind="view" target={item.id} />
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, alignItems: 'center', marginBottom: 16, fontSize: 13 }}>
          <Link href={`/${section}`} className="edu-badge">{sections[section].title}</Link>
          {category?.data?.name && <span className="edu-badge">{category.data.name}</span>}
          {seriesInfo && (
            <Link href={`/series/${encodeURIComponent(seriesInfo.slug)}`} className="edu-badge edu-badge--gold">
              <Layers size={13} aria-hidden="true" />
              <span>{seriesInfo.title}</span>
            </Link>
          )}
        </div>

        <div className="edu-watch-layout">
          <div className="edu-watch-primary">
            <section className="edu-watch-stage" aria-label={`مشغل ${item.title}`}>
              {media ? (
                media.provider === 'youtube' ? (
                  <YouTubePlayer id={media.object_path} title={item.title} contentId={item.id} />
                ) : media.mime_type.startsWith('video/') ? (
                  <VideoPlayer
                    src={media.url}
                    id={item.id}
                    poster={cover?.url ?? media.posterUrl}
                    originalSrc={media.originalUrl}
                    optimized={media.optimized}
                    subtitleSrc={subtitleAsset?.url}
                  />
                ) : (
                  <p className="notice">صيغة الفيديو غير مدعومة للتشغيل المباشر.</p>
                )
              ) : (
                <p className="notice" style={{ margin: 20 }}>ملف الفيديو غير متاح للتشغيل حاليًا.</p>
              )}
            </section>

            <section className="edu-watch-meta">
              <h1 style={{ fontSize: 'clamp(22px, 2.8vw, 30px)', margin: 0 }}>{item.title}</h1>
              <div style={{ display: 'flex', flexWrap: 'wrap', gap: 14, color: 'var(--muted)', fontSize: 13 }}>
                <span>{item.speaker}</span>
                {item.published_at && <span>تاريخ النشر: {new Date(item.published_at).toLocaleDateString('ar-EG')}</span>}
                {d?.recorded_on && <span>تاريخ التسجيل: {d.recorded_on}</span>}
                {media?.duration_seconds != null && <span>المدة: {Math.max(1, Math.round(media.duration_seconds / 60))} دقيقة</span>}
              </div>
              {item.summary && <p style={{ fontWeight: 600 }}>{item.summary}</p>}
              {item.description && <p className="archive-prose" style={{ margin: 0 }}>{item.description}</p>}

              <div className="edu-watch-actions">
                <FavoriteButton id={item.id} />
                <ShareButton />
                <ReportIssueButton targetType="lesson" targetId={item.id} label="الإبلاغ عن مشكلة" />
                {item.allow_download && media && media.provider !== 'youtube' && (
                  <a className="c6-button" href={media.originalUrl} download>تحميل الفيديو</a>
                )}
              </div>
            </section>

            <LessonNotesWidget contentId={item.id} />
            <ContentCommentsWidget contentId={item.id} enabled={commentsEnabled} />
          </div>

          <aside className="edu-playlist" aria-label="قائمة دروس السلسلة">
            <div className="edu-playlist__head">
              <h2>{seriesInfo ? seriesInfo.title : 'دروس أخرى مقترحة'}</h2>
              <small className="muted">
                {playlist.length
                  ? `${playlist.filter(x => x.completed).length} من ${playlist.length} درس مكتمل`
                  : 'استعرض المحاضرات ذات الصلة'}
              </small>
            </div>
            <ul className="edu-playlist__list">
              {playlist.length ? (
                playlist.map(ep => {
                  const isCurrent = ep.contentId === item.id;
                  return (
                    <li key={ep.episodeId + ep.contentId}>
                      <Link
                        href={`/${ep.contentKind === 'clip' ? 'clips' : 'video'}/~${ep.contentId}`}
                        className={`edu-playlist__item${isCurrent ? ' is-current' : ''}${ep.completed ? ' is-completed' : ''}`}
                        aria-current={isCurrent ? 'page' : undefined}
                      >
                        <span className="edu-playlist__num">
                          {ep.completed ? <CheckCircle2 size={15} /> : ep.position}
                        </span>
                        <span style={{ flex: 1, minWidth: 0 }}>{ep.contentTitle || ep.episodeTitle}</span>
                        {isCurrent && <PlayCircle size={16} aria-hidden="true" />}
                      </Link>
                    </li>
                  );
                })
              ) : (
                relatedRows.map((relItem, idx) => (
                  <li key={relItem.id}>
                    <Link href={`/${section}/~${relItem.id}`} className="edu-playlist__item">
                      <span className="edu-playlist__num">{idx + 1}</span>
                      <span style={{ flex: 1, minWidth: 0 }}>{relItem.title}</span>
                    </Link>
                  </li>
                ))
              )}
            </ul>
          </aside>
        </div>

        {relatedRows.length > 0 && (
          <section className="section-block">
            <h2>مواد مرئية ذات صلة</h2>
            <Cards rows={relatedRows} />
          </section>
        )}
      </Frame>
    );
  }

  return (
    <Frame>
      <Link href={`/${section}`}>{sections[section].title}</Link>
      <article className="panel archive-detail royal-archive-detail" data-kind={kind}>
        <Engagement kind="view" target={item.id} />
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, marginBottom: 10 }}>
          {kind === 'fatwa' && d?.is_pinned && (
            <span className="edu-badge edu-badge--gold">
              <Pin size={13} aria-hidden="true" />
              <span>فتوى مثبتة</span>
            </span>
          )}
          {category?.data?.name && <span className="edu-badge">{category.data.name}</span>}
        </div>

        <h1>{kind === 'fatwa' && d ? d.question : item.title}</h1>
        {cover && cover.mime_type.startsWith('image/') && (
          <div className="archive-cover" role="img" aria-label="غلاف المادة" style={{ backgroundImage: `url(${JSON.stringify(cover.url)})` }} />
        )}

        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 10, alignItems: 'center', marginBlock: 12 }}>
          <ShareButton />
          {kind==='fatwa'&&<PrintButton/>}
          <FavoriteButton id={item.id} />
          <ReportIssueButton targetType={kind === 'fatwa' ? 'fatwa' : 'content'} targetId={item.id} />
        </div>

        <p className="muted">
          {kind === 'fatwa' && d?.responder_name ? `المجيب: ${d.responder_name}` : item.speaker}
          {item.published_at ? ` · ${new Date(item.published_at).toLocaleDateString('ar-EG')}` : ''}
        </p>
        <p>{item.summary}</p>

        {kind === 'book' && d && (
          <section className="athari-book-metadata">
            {d.author && <p><strong>المؤلف:</strong> {d.author}</p>}
            {d.editor && <p><strong>المحقق / المراجع:</strong> {d.editor}</p>}
            {d.publisher && <p><strong>الناشر:</strong> {d.publisher}</p>}
            {d.page_count && <p><strong>عدد الصفحات:</strong> {d.page_count}</p>}
            {d.issued_on && <p><strong>تاريخ الإصدار:</strong> {d.issued_on}</p>}
            {category?.data?.name && <p><strong>التصنيف:</strong> {category.data.name}</p>}
            {d.source && <p><strong>المصدر:</strong> {d.source}</p>}
            {d.rights_note && <p><strong>الحقوق:</strong> {d.rights_note}</p>}
          </section>
        )}

        {media?.duration_seconds != null && <p>المدة: {Math.round(media.duration_seconds / 60)} دقيقة</p>}
        {d?.recorded_on && <p>تاريخ التسجيل: {d.recorded_on}</p>}
        {kind !== 'article' && <p className="archive-prose">{item.description}</p>}

        {!d ? (
          <p className="notice">تفاصيل المادة غير متاحة حاليًا.</p>
        ) : (
          <>
            {kind === 'fatwa' && (
              <section className="fatwa-answer">
                <script
                  nonce={(await headers()).get('x-nonce')??undefined}
                  type="application/ld+json"
                  dangerouslySetInnerHTML={{
                    __html: fatwaArticle({
                      id: item.id,
                      question: String(d.question),
                      answer: String(d.answer),
                      summary: item.summary,
                      published: item.published_at,
                      author: d.responder_name || item.speaker,
                    }),
                  }}
                />
                <span className="eyebrow">الفتوى المعتمدة</span>
                <h2>الإجابة التفصيلية</h2>
                <ReadingModeText text={String(d.answer)} title={item.title} />
                <div className="fatwa-source">
                  <strong>المصدر: {d.source}</strong>
                  <p>رقم المادة: {d.fatwa_number??item.id}</p>
                  {d.reference && <p>المرجع: {d.reference}</p>}
                  {d.issued_on && <p>تاريخ الفتوى: {d.issued_on}</p>}
                </div>
              </section>
            )}

            {kind === 'article' && (
              <section style={{ marginBlock: 20 }}>
                <div className="athari-book-metadata">
                  {d.author && <p><strong>الكاتب:</strong> {d.author}</p>}
                  {d.reading_minutes && <p><strong>مدة القراءة التقديرية:</strong> {d.reading_minutes} دقيقة</p>}
                  {d.source && <p><strong>المصدر:</strong> {d.source}</p>}
                  {d.reference && <p><strong>المرجع:</strong> {d.reference}</p>}
                </div>
                <ReadingModeText text={String(d.body ?? '')} title={item.title} />
              </section>
            )}

            {kind === 'transcript' && (
              <>
                <Transcript
                  body={String(d.body ?? '')}
                  segments={timedSegments}
                  audioSrc={transcriptAudio?.mime_type.startsWith('audio/') ? transcriptAudio.url : undefined}
                />
                {transcriptPdf?.mime_type === 'application/pdf' && (
                  <section>
                    <h2>نسخة PDF من التفريغ</h2>
                    <iframe title="ملف PDF للتفريغ" className="archive-pdf" src={transcriptPdf.url} />
                    {item.allow_download && (
                      <p>
                        <a className="archive-link" href={transcriptPdf.originalUrl} download>تحميل ملف التفريغ</a>
                      </p>
                    )}
                  </section>
                )}
                {relatedLesson?.data && (
                  <p className="athari-related-link">
                    <strong>الدرس المرتبط:</strong> <Link href={href(relatedLesson.data as Entry)}>{relatedLesson.data.title}</Link>
                  </p>
                )}
                {relatedSeries?.data && (
                  <p className="athari-related-link">
                    <strong>السلسلة العلمية:</strong>{' '}
                    <Link href={`/series/${encodeURIComponent(relatedSeries.data.slug)}`}>{relatedSeries.data.title}</Link>
                    {relatedEpisode?.data && <> — الحلقة {relatedEpisode.data.position}: {relatedEpisode.data.title}</>}
                  </p>
                )}
              </>
            )}

            {kind === 'book' && (
              <>
                {media?.mime_type === 'application/pdf' ? (
                  <BookReader contentId={item.id} src={media.url} title={item.title} />
                ) : (
                  <p className="notice">ملف PDF غير متاح للقراءة حاليًا.</p>
                )}
                {typeof d.searchable_text === 'string' && d.searchable_text.trim() && (
                  <details className="athari-book-text">
                    <summary>عرض النص العلمي القابل للبحث</summary>
                    <div className="archive-prose">{d.searchable_text}</div>
                  </details>
                )}
              </>
            )}

            {media && (
              <>
                {kind === 'audio' && media.mime_type.startsWith('audio/') ? (
                  <TrackButtons track={{ id: item.id, title: item.title }} offline={item.allow_download} />
                ) : kind === 'fatwa' && media.provider === 'youtube' ? (
                  <YouTubePlayer id={media.object_path} title={item.title} />
                ) : kind === 'fatwa' && media.mime_type.startsWith('audio/') ? (
                  <AudioPlayer src={media.url} />
                ) : kind === 'fatwa' && media.mime_type.startsWith('video/') ? (
                  <VideoPlayer src={media.url} id={item.id} />
                ) : kind === 'fatwa' && media.mime_type.startsWith('image/') ? (
                  <a href={media.url} target="_blank" rel="noreferrer">عرض صورة المصدر</a>
                ) : null}
                {item.allow_download && media.provider !== 'youtube' && (
                  <a className="archive-link" href={media.originalUrl} download>فتح الملف للتحميل</a>
                )}
              </>
            )}

            {kind === 'audio' && !media && <p className="notice">ملف المادة غير متاح للتشغيل حاليًا.</p>}
          </>
        )}
      </article>

      <div style={{ display: 'grid', gap: 18, marginTop: 22 }}>
        <LessonNotesWidget contentId={item.id} />
        <ContentCommentsWidget contentId={item.id} enabled={commentsEnabled} />
      </div>

      {relatedRows.length > 0 && (
        <section className="section-block">
          <h2>{kind === 'fatwa' ? 'فتاوى ذات صلة' : kind === 'book' ? 'مواد علمية مرتبطة' : 'مواد أخرى'}</h2>
          <Cards rows={relatedRows} />
        </section>
      )}
    </Frame>
  );
}
