import Link from 'next/link';
import type { ReactNode } from 'react';
import { Eye, PlayCircle, BookOpen, Search } from 'lucide-react';
import {ArchiveMasthead} from './archive-masthead';
import { archive, href, list, sectionOf as sectionPath, type Entry, type Query } from '../lib/archive';
import { Header, Footer } from './site-chrome';
import { cardMedia, categories, type CardMedia } from '../lib/experience';
import { Art } from './art';
import { TrackButtons, FavoriteButton } from './experience-client';
import { ArchiveFilter } from './archive-filter';
import { Engagement } from './engagement';

export function Frame({ children }: { children: ReactNode }) {
  return (
    <>
      <Header />
      <main id="main" className="shell section-block royal-inner-page">
        {children}
      </main>
      <Footer />
    </>
  );
}

function formatDuration(seconds?: number): string | null {
  if (!seconds || !Number.isFinite(seconds) || seconds <= 0) return null;
  const total = Math.floor(seconds);
  const h = Math.floor(total / 3600);
  const m = Math.floor((total % 3600) / 60);
  const s = total % 60;
  if (h > 0) return `${h}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
  return `${m}:${String(s).padStart(2, '0')}`;
}

const kindLabels: Record<string, string> = {
  audio: 'صوتيات',
  video: 'مرئيات',
  book: 'كتاب',
  transcript: 'تفريغ',
  article: 'فائدة مكتوبة',
  series: 'سلسلة',
  course: 'دورة علمية',
  clip: 'مقطع',
  fatwa: 'فتوى',
};

export async function Cards({ rows, media }: { rows: Entry[]; media?: Record<string, CardMedia> }) {
  const visuals = media ?? (await cardMedia(rows));
  if (!rows.length) {
    return <div className="royal-empty"><BookOpen size={38} strokeWidth={1.3} aria-hidden="true"/><h2>لا توجد مواد منشورة مطابقة حاليًا.</h2><p>يمكنك تجربة بحث مختلف أو اختيار تصنيف آخر.</p></div>;
  }

  const allVideos = rows.every(r => r.kind === 'video' || r.kind === 'clip');

  if (allVideos) {
    return (
      <div className="edu-video-grid">
        {rows.map(e => {
          const path = `/${sectionPath(e.kind)}/~${e.id}`;
          const m = visuals[e.id];
          const duration = formatDuration(m?.duration);
          return (
            <article className="edu-video-card" key={e.id}>
              <Link href={path} aria-label={e.title} className="edu-video-card__thumb">
                <Art kind={e.kind} src={m?.cover} />
                {duration && <span className="edu-video-card__duration">{duration}</span>}
              </Link>
              <div className="edu-video-card__body">
                <div className="edu-video-card__badges">
                  <span className="edu-badge">{kindLabels[e.kind] ?? e.kind}</span>
                  {m?.category && <span className="edu-badge">{m.category}</span>}
                  {m?.series && <span className="edu-badge edu-badge--gold">{m.series}</span>}
                </div>
                <h3 className="edu-video-card__title">
                  <Link href={path}>{e.title}</Link>
                </h3>
                {e.summary && <p className="edu-video-card__summary">{e.summary.slice(0, 180)}</p>}
                <div className="edu-video-card__foot">
                  <div style={{ display: 'flex', alignItems: 'center', gap: 10 }}>
                    {e.published_at && <span>{new Date(e.published_at).toLocaleDateString('ar-EG')}</span>}
                    {typeof m?.views === 'number' && m.views > 0 && (
                      <span style={{ display: 'inline-flex', alignItems: 'center', gap: 4 }}>
                        <Eye size={13} aria-hidden="true" />
                        {m.views.toLocaleString('ar-EG')}
                      </span>
                    )}
                  </div>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
                    <FavoriteButton id={e.id} />
                    <Link className="edu-btn edu-btn--primary" href={path}>
                      <PlayCircle size={15} aria-hidden="true" />
                      <span>مشاهدة</span>
                    </Link>
                  </div>
                </div>
              </div>
            </article>
          );
        })}
      </div>
    );
  }

  return (
    <div className="section-grid">
      {rows.map(e => {
        const path = ['series','course'].includes(e.kind) ? href(e) : `/${sectionPath(e.kind)}/~${e.id}`;
        const m = visuals[e.id];
        return (
          <article className="section-card" key={e.id}>
            <Link href={path} aria-label={e.title}>
              <Art kind={e.kind} src={m?.cover} />
            </Link>
            <div className="c6-card-body">
              <div className="c6-meta">
                <span className="eyebrow">{kindLabels[e.kind] ?? e.kind}</span>
                {m?.category && <span>{m.category}</span>}
                {e.published_at && <span>{new Date(e.published_at).toLocaleDateString('ar-EG')}</span>}
                {(m?.duration ?? 0) > 0 && <span>{Math.max(1, Math.round(m.duration! / 60))} دقيقة</span>}
                {typeof m?.views === 'number' && m.views > 0 && <span>{m.views.toLocaleString('ar-EG')} مشاهدة</span>}
              </div>
              <h3><Link href={path}>{e.title}</Link></h3>
              <p>{(e.summary ?? '').slice(0, 180)}</p>
              <div className="c6-actions">
                {e.kind === 'audio' && <TrackButtons track={{ id: e.id, title: e.title }} />}
                {!['series','course'].includes(e.kind) && <FavoriteButton id={e.id} />}
                <Link className="c6-button" href={path}>
                  {e.kind === 'video' || e.kind === 'clip' ? 'مشاهدة' : 'التفاصيل'}
                </Link>
              </div>
            </div>
          </article>
        );
      })}
    </div>
  );
}

export async function Listing({
  title,
  kind,
  query,
  path,
  switches,
}: {
  title: string;
  kind: string | null;
  query: Query;
  path: string;
  switches?: {value:string;label:string}[];
}) {
  const [result, cats, visualCats, fatwas] = await Promise.all([
    list(kind, kind === null && query.q && !query.sort ? { ...query, sort: 'relevance' } : query),
    (async () => {
      const c = await archive();
      return c.from('categories').select('id,name').order('name');
    })(),
    categories(),
    kind === null && typeof query.q === 'string' && query.q.trim()
      ? list('fatwa', { ...query, page: '1', sort: 'relevance' }, 3)
      : Promise.resolve(null),
  ]);

  if (cats.error) throw new Error('تعذر قراءة التصنيفات');
  const link = (page: number) =>
    `${path}?${new URLSearchParams({
      q: query.q ?? '',
      category: query.category ?? '',
      sort: query.sort ?? (kind === 'fatwa' || (kind === null && query.q) ? 'relevance' : 'newest'),
      page: String(page),
      ...(query.type ? {type:query.type} : {}),
    })}`;

  return (
    <Frame>
      <ArchiveMasthead title={title==='الكتب'?'الكتب والمؤلفات':title} kind={kind}/>


      {switches && <nav className="archive-pages archive-type-tabs" aria-label="نوع المادة">
        {switches.map(tab=><Link key={tab.value} aria-current={(query.type??'')===tab.value?'page':undefined} href={path+'?'+new URLSearchParams({type:tab.value,q:query.q??'',category:query.category??'',sort:query.sort??'newest'})}>{tab.label}</Link>)}
      </nav>}


      {visualCats.length > 0 && (
        <section className="royal-category-group" aria-label="التصنيفات"><h2>تصفّح حسب التصنيف</h2><div className="c6-categories">
          {visualCats.slice(0, 8).map(x => (
            <Link
              key={x.id}
              className="section-card"
              href={`${path}?${new URLSearchParams({
                q: query.q ?? '',
                category: x.id,
                ...(query.type ? {type:query.type} : {}),
                sort: query.sort ?? (kind === 'fatwa' || (kind === null && query.q) ? 'relevance' : 'newest'),
              })}`}
            >
              <Art kind="series" src={x.cover} />
              <div className="c6-card-body">{x.name}</div>
            </Link>
          ))}
        </div></section>
      )}

      <ArchiveFilter
        path={path}
        query={query}
        categories={cats.data.map(c => ({ id: String(c.id), name: String(c.name) }))}
      />

      {typeof query.q === 'string' && query.q.trim() && <Engagement kind="search" target={kind ?? 'all'} />}

      {fatwas && fatwas.rows.length > 0 && (
        <section className="fatwa-feature">
          <h2>فتاوى ذات صلة بسؤالك</h2>
          <Cards rows={fatwas.rows} />
          <Link href={'/fatwas?' + new URLSearchParams({ q: query.q ?? '', sort: 'relevance' })}>كل نتائج الفتاوى</Link>
        </section>
      )}

      {kind === 'fatwa' && query.q && !result.rows.length && (
        <p className="notice">لم نجد فتوى مطابقة. جرّب كلمات أقل أو تصنيفًا آخر. لا يتم توليد إجابات تلقائية.</p>
      )}

      <div className="royal-results-heading"><div><span className="eyebrow">المواد المنشورة</span><h2>{query.q?'نتائج البحث':'استكشف المحتوى'}</h2></div><span><Search size={15} aria-hidden="true"/> {result.rows.length.toLocaleString('ar-EG')} مادة في هذه الصفحة</span></div>
      <Cards rows={result.rows} />

      <nav className="archive-pages" aria-label="صفحات النتائج">
        {result.page > 1 && <Link href={link(result.page - 1)}>السابق</Link>}
        <span>صفحة {result.page}</span>
        {result.more && <Link href={link(result.page + 1)}>التالي</Link>}
      </nav>
    </Frame>
  );
}
