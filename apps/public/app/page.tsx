import Link from 'next/link';
import { SECTIONS } from '@athari/shared';
import { identity, identityArt } from '../lib/identity';
import { publicMetadata } from '../lib/seo';
import { archive, list, type Entry } from '../lib/archive';
import { categories, cardMedia, liveSetting } from '../lib/experience';
import { Header, Footer } from './site-chrome';
import { Cards } from './archive-ui';
import { SearchBox } from './search-box';
import { Art, SymbolArt } from './art';
import { InstallButton, RecentList } from './experience-client';

export const dynamic = 'force-dynamic';

export async function generateMetadata() {
  const branding = await identity();
  return publicMetadata('/', branding.name, branding.description);
}

export default async function Home() {
  const [branding, cats, live, settings, groups, transcripts, biography] = await Promise.all([
    identityArt(),
    categories(),
    liveSetting(),
    archive().from('site_settings').select('value').eq('key', 'homepage_sections').eq('is_public', true).maybeSingle(),
    Promise.all(SECTIONS.map(section => list(
      ({ books: 'book', clips: 'clip', fatwas: 'fatwa' } as Record<string, string>)[section.key] ?? section.key,
      {},
      3,
    ))),
    list('transcript', {}, 3),
    archive().from('site_settings').select('value').eq('key','biography').eq('is_public',true).maybeSingle(),
  ]);

  if (settings.error) throw new Error('تعذر قراءة إعدادات العرض');

  const configured: unknown = settings.data?.value;
  const keys = Array.isArray(configured)
    ? [...new Set(configured.filter((key): key is string => typeof key === 'string' && SECTIONS.some(section => section.key === key)))]
    : SECTIONS.map(section => section.key);

  const biographyValue=biography.data?.value;
  const biographyFields=biographyValue&&typeof biographyValue==='object'?biographyValue as Record<string,unknown>:{};
  const hasBiography=!biography.error&&['introduction','early_life','teachers','writings','credentials','activities'].some(key=>typeof biographyFields[key]==='string'&&String(biographyFields[key]).trim());
  const hasFatwas = groups.some((group,index)=>SECTIONS[index]?.key==='fatwas'&&group.rows.length>0);

  const views = await archive()
    .from('content_views')
    .select('view_count,content_items!inner(id,kind,title,slug,summary,published_at,status,deleted_at)')
    .eq('content_items.status','Published')
    .is('content_items.deleted_at',null)
    .or('published_at.is.null,published_at.lte.now',{foreignTable:'content_items'})
    .order('view_count', { ascending: false })
    .gt('view_count', 0)
    .limit(3);
  if (views.error) throw new Error('تعذر قراءة المشاهدات');

  const popular = (views.data ?? [])
    .flatMap(view => {
      const content = view.content_items;
      return Array.isArray(content) ? content : [content];
    })
    .filter((content):content is NonNullable<typeof content>=>content!=null) as Entry[];

  const visibleKeys = keys.filter(key => {
    const index = SECTIONS.findIndex(section => section.key === key);
    return index >= 0 && groups[index].rows.length > 0;
  });
  const visibleRows = visibleKeys.flatMap(key => {
    const index = SECTIONS.findIndex(section => section.key === key);
    return index >= 0 ? groups[index].rows : [];
  });
  const visuals = await cardMedia([...visibleRows, ...transcripts.rows, ...popular]);

  return <>
    <Header />
    <main id="main" className="shell home-main">
      <section className="home-hero" aria-labelledby="home-title">
        <div className="home-hero__ornament" aria-hidden="true" />
        <div className="home-hero__copy">
          <span className="home-kicker"><span /> أرشيف علمي ودعوي موثّق</span>
          <h1 id="home-title">{branding.name}</h1>
          <p>{branding.description}</p><p>رسالتنا حفظ التراث العلمي وتيسير الوصول إلى الكتب والدروس والمواد المنشورة للباحثين وطلاب العلم.</p>
          <div className="home-hero__search"><SearchBox /></div>
          <div className="home-hero__actions">
            <Link className="home-button home-button--bronze" href="/books">تصفح المكتبة العلمية</Link>
            <Link className="home-button home-button--outline" href="/series">استكشف السلاسل العلمية</Link>
          </div>
        </div>
        <div className="home-hero__visual" aria-label="هوية المكتبة العلمية">
          {branding.hero
            ? <div className="home-hero__image" role="img" aria-label="الصورة الرئيسية للمنصة" style={{ backgroundImage: `url(${JSON.stringify(branding.hero)})` }} />
            : <div className="home-hero__symbol"><SymbolArt kind="book" /></div>}
          <div className="home-hero__seal"><span>تراث علمي</span><strong>قراءة · سماع · بحث</strong></div>
        </div>
      </section>

      <section className="home-shortcuts" aria-label="روابط سريعة">
        <Link href="/library" className="home-shortcut">
          <span className="home-shortcut__icon" aria-hidden="true">⌑</span>
          <span><strong>مكتبتي الشخصية</strong><small>موادك المحفوظة وتقدمك</small></span>
          <span className="home-shortcut__arrow" aria-hidden="true">←</span>
        </Link>
        <Link href="/series" className="home-shortcut">
          <span className="home-shortcut__icon" aria-hidden="true">▤</span>
          <span><strong>السلاسل العلمية</strong><small>دروس مرتبة في مسارات</small></span>
          <span className="home-shortcut__arrow" aria-hidden="true">←</span>
        </Link>
        <Link href="/live" className="home-shortcut">
          <span className="home-shortcut__icon" aria-hidden="true">◉</span>
          <span><strong>البث المباشر</strong><small>تابع البث والأرشيف</small></span>
          <span className="home-shortcut__arrow" aria-hidden="true">←</span>
        </Link>
        <div className="home-shortcut home-shortcut--install">
          <span className="home-shortcut__icon" aria-hidden="true">＋</span>
          <span><strong>استخدم المنصة بسهولة</strong><small>أضفها إلى جهازك</small></span>
          <InstallButton />
        </div>
      </section>

      {hasFatwas&&<section className="home-fatwa" aria-labelledby="home-fatwa-title">
        <div>
          <span className="home-section-kicker">بحث موثّق في الأجوبة</span>
          <h2 id="home-fatwa-title">تبحث عن فتوى منشورة؟</h2>
          <p>ابحث في الأسئلة والأجوبة المتاحة داخل أرشيف المنصة.</p>
        </div>
        <form action="/fatwas" className="home-fatwa__form">
          <label className="sr-only" htmlFor="home-fatwa-query">ابحث في الفتاوى</label>
          <input id="home-fatwa-query" name="q" placeholder="اكتب كلمات من السؤال أو الإجابة" maxLength={200} required />
          <input type="hidden" name="sort" value="relevance" />
          <button type="submit">بحث في الفتاوى</button>
        </form>
      </section>}

      <RecentList />

      {live && <section className="home-live" aria-labelledby="home-live-title">
        <div className="home-live__mark" aria-hidden="true">●</div>
        <div><span className="home-section-kicker">نافذة البث</span><h2 id="home-live-title">{live.title}</h2><p>انتقل إلى صفحة البث لمعرفة الحالة ومتابعة الأرشيف.</p></div>
        <Link href="/live">صفحة البث <span aria-hidden="true">←</span></Link>
      </section>}

      {hasBiography&&<section className="section-block home-content-section" aria-labelledby="home-biography-title"><div className="home-section-heading"><div><span className="home-section-kicker">السيرة العلمية</span><h2 id="home-biography-title">التعريف بالشيخ</h2></div><Link href="/biography">قراءة السيرة كاملة ←</Link></div><p>{String(biographyFields.introduction??biographyFields.early_life??biographyFields.teachers??"").slice(0,400)}</p></section>}

      <section className="home-about" aria-labelledby="home-about-title">
        <div className="home-about__ornament" aria-hidden="true"><SymbolArt kind="series" /></div>
        <div>
          <span className="home-section-kicker">حفظ العلم وتيسير الوصول إليه</span>
          <h2 id="home-about-title">مساحة واحدة لمصادر متعددة</h2>
          <p>تجمع المنصة المواد العلمية والدعوية المنشورة، وتربط الكتب بالدروس والسلاسل والتفريغات لتسهيل الوصول إلى المادة ومتابعتها.</p>
          <Link href="/about" className="home-text-link">تعرف على المنصة <span aria-hidden="true">←</span></Link>
        </div>
      </section>

      {visibleKeys.length > 0 && <section id="sections" className="section-block home-sections" aria-labelledby="home-sections-title">
        <div className="home-section-heading">
          <div><span className="home-section-kicker">تصفح حسب نوع المادة</span><h2 id="home-sections-title">أقسام التراث</h2></div>
          <span>اختر القسم للوصول إلى مواده</span>
        </div>
        <div className="section-grid">
          {visibleKeys.map(key => SECTIONS.find(section => section.key === key)!).map(section => <Link className="section-card home-section-card" key={section.key} href={`/${section.key}`}>
            <Art kind={section.key === 'books' ? 'book' : section.key === 'clips' ? 'clip' : section.key === 'fatwas' ? 'fatwa' : section.key} />
            <div className="c6-card-body">
              <h3>{section.title}</h3>
              <p>{section.description}</p>
              <span className="archive-link">تصفح القسم <span aria-hidden="true">←</span></span>
            </div>
          </Link>)}
        </div>
      </section>}

      {cats.length > 0 && <section className="section-block home-categories" aria-labelledby="home-categories-title">
        <div className="home-section-heading">
          <div><span className="home-section-kicker">موضوعات وتصنيفات</span><h2 id="home-categories-title">التصنيفات العلمية</h2></div>
          <Link href="/search">البحث في جميع التصنيفات ←</Link>
        </div>
        <div className="c6-categories">
          {cats.map(category => <Link className="section-card" key={category.id} href={`/search?category=${category.id}`}>
            <Art kind="series" src={category.cover} />
            <div className="c6-card-body">{category.name}</div>
          </Link>)}
        </div>
      </section>}

      {transcripts.rows.length > 0 && <section className="section-block home-content-section">
        <div className="home-section-heading"><div><span className="home-section-kicker">النصوص العلمية</span><h2>التفريغات العلمية</h2></div><Link href="/transcripts">عرض كل التفريغات <span aria-hidden="true">←</span></Link></div>
        <Cards rows={transcripts.rows} media={visuals} />
      </section>}

      {visibleKeys.map(key => {
        const index = SECTIONS.findIndex(section => section.key === key);
        const section = SECTIONS[index];
        return <section className="section-block home-content-section" key={key}>
          <div className="home-section-heading">
            <div><span className="home-section-kicker">من الأرشيف</span><h2>{section.title}</h2></div>
            <Link href={`/${key}`}>عرض الكل <span aria-hidden="true">←</span></Link>
          </div>
          <Cards rows={groups[index].rows} media={visuals} />
        </section>;
      })}

      {popular.length > 0 && <section className="section-block home-content-section">
        <div className="home-section-heading"><div><span className="home-section-kicker">الأكثر تفاعلًا</span><h2>الأكثر مشاهدة</h2></div></div>
        <Cards rows={popular} media={visuals} />
      </section>}
    </main>
    <Footer />
  </>;
}
