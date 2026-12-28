import {identityArt,identity,scholarProfileArt} from '../lib/identity';
import {publicMetadata} from '../lib/seo';
import Link from 'next/link';
import Image from 'next/image';
import {SECTIONS} from '@athari/shared';
import {Header,Footer} from './site-chrome';
import {Cards} from './archive-ui';
import {SearchBox} from './search-box';
import {Art} from './art';
import {RecentList,InstallButton} from './experience-client';
import {categories,liveSetting,cardMedia} from '../lib/experience';
import {archive,list,type Entry} from '../lib/archive';
import {T} from './components/language-ui';
import {CourseCard} from './courses/course-card';
import type {Course} from '../lib/courses';
export const dynamic="force-dynamic";
export async function generateMetadata(){const b=await identity();return publicMetadata('/',b.name,b.description);}
export default async function Home(){const db=await archive();const [branding,cats,live,settings,groups,scholar]=await Promise.all([identityArt(),categories(),liveSetting(),db.from('site_settings').select('value').eq('key','homepage_sections').eq('is_public',true).maybeSingle(),Promise.all(SECTIONS.map(s=>list(({books:'book',transcripts:'transcript',articles:'article',clips:'clip',fatwas:'fatwa'} as Record<string,string>)[s.key]??s.key,{},3))),scholarProfileArt()]);if(settings.error)throw new Error('تعذر قراءة إعدادات العرض');const configured:unknown=settings.data?.value;const keys=Array.isArray(configured)?[...new Set(configured.filter((k):k is string=>typeof k==='string'&&SECTIONS.some(s=>s.key===k)))]:SECTIONS.map(s=>s.key);const views=await db.from('content_views').select('view_count,content_items!inner(id,kind,title,slug,summary,published_at)').order('view_count',{ascending:false}).gt('view_count',0).limit(3);if(views.error)throw new Error('تعذر قراءة المشاهدات');const popular=(views.data??[]).flatMap((v:{content_items:Entry|Entry[]|null})=>{const c=v.content_items;return Array.isArray(c)?c:[c]}).filter(Boolean) as Entry[];const courseRows=await db.from('courses').select('*').neq('status','draft').order('created_at',{ascending:false}).limit(3);const courses=(courseRows.data??[]) as Course[];const visuals=await cardMedia([...keys.flatMap(k=>groups[SECTIONS.findIndex(s=>s.key===k)].rows),...popular]);return (
  <>
    <Header />
    <main id="main" className="shell ath-home">
      <section className="hero ath-home-hero" aria-labelledby="ath-home-title">
        <div className="ath-home-hero-copy">
          <span className="eyebrow ath-home-eyebrow">
            <T ar="منارة علمية لحفظ التراث ونشره" en="A scholarly home for preserving and sharing heritage" />
          </span>
          <h1 id="ath-home-title">{branding.name}</h1>
          <p>
            <T
              ar={branding.description}
              en="Explore lessons, books, scholarly series, and documented answers in one carefully organized archive."
            />
          </p>
          <div className="ath-home-search"><SearchBox /></div>
          <div className="ath-home-actions">
            <Link className="ath-home-primary" href="/books">
              <T ar="استكشف المكتبة العلمية" en="Explore the library" />
            </Link>
            <Link className="ath-home-secondary" href="/lessons">
              <T ar="استكشف الدروس" en="Listen to lessons" />
            </Link>
            {courses.length>0&&<Link className="ath-home-secondary" href="/courses">الدورات العلمية</Link>}
          </div>
          <div className="ath-home-trustline" aria-label="مميزات المنصة">
            <span><i aria-hidden="true">✦</i> محتوى علمي منظم</span>
            <span><i aria-hidden="true">✦</i> وصول سهل للمواد</span>
            <span><i aria-hidden="true">✦</i> مكتبة شخصية اختيارية</span>
          </div>
        </div>
        <div className="ath-home-portrait-wrap">
          <div className="ath-home-portrait">
            <Image src="/sheikh-imam-home.webp" alt="صورة الشيخ إمام بن علي الأثري" fill
              sizes="(max-width: 600px) 260px, (max-width: 1024px) 350px, 390px"
              priority className="ath-home-portrait-image"/>
          </div>
          <div className="ath-home-portrait-caption">
            <span>التراث العلمي والدعوي</span>
            <strong>علمٌ يُحفظ، وأثرٌ يُنشر</strong>
          </div>
          <span className="ath-home-ornament" aria-hidden="true">۞</span>
        </div>
      </section>

      <nav className="ath-home-shortcuts" aria-label="روابط سريعة">
        <Link href="/books"><span aria-hidden="true">▤</span><span>الكتب والمؤلفات</span></Link>
        <Link href="/audio"><span aria-hidden="true">♫</span><span>الدروس الصوتية</span></Link>
        <Link href="/video"><span aria-hidden="true">▷</span><span>الدروس المرئية</span></Link>
        <Link href="/series"><span aria-hidden="true">۞</span><span>السلاسل العلمية</span></Link>
        <Link href="/fatwas"><span aria-hidden="true">؟</span><span>الفتاوى</span></Link>
        <Link href="/ask-fatwa"><span aria-hidden="true">✉</span><span>أرسل سؤالًا شرعيًا</span></Link>
      </nav>

      {(
        <section className="home-scholar section-block" aria-labelledby="home-scholar-title"><div className="home-scholar-crest" aria-hidden="true">۞</div>
          <div className="home-scholar-photo"><Image src="/sheikh-imam-home.webp" alt="الشيخ إمام بن علي الأثري" fill sizes="(max-width:640px) 240px, 320px" className="home-scholar-img"/>{scholar.portrait && <span className="home-scholar-secondary"><Art kind="scholar" src={scholar.portrait} /></span>}</div>
          <div>
            {scholar.title && <span className="eyebrow">{scholar.title}</span>}
            <h2 id="home-scholar-title">{scholar.name}</h2>
            <p>{scholar.short_bio || "صفحة التعريف بالشيخ تجمع سيرته العلمية وما يُنشر من دروسه ومؤلفاته وفتاواه."}</p><div className="home-scholar-links"><Link href="/about">عن الشيخ والمنصة ←</Link><Link href="/lessons">استكشف الدروس ←</Link></div>
            {scholar.biography && (
              <details>
                <summary>نبذة تعريفية موسعة</summary>
                <p>{scholar.biography}</p>
              </details>
            )}
          </div>
        </section>
      )}

      <section className="ath-register-invite ath-home-register">
        <div>
          <span>مساحتك العلمية الخاصة</span>
          <h2>اجعل رحلتك العلمية أكثر تنظيمًا</h2>
          <p>أنشئ حسابًا مجانيًا لتحفظ المواد في مكتبتك، وتتابع قراءتك واستماعك، وتعود إلى ما يهمك بسهولة. تصفح المحتوى العام متاح دون تسجيل.</p>
        </div>
        <div className="ath-register-actions">
          <Link href="/register">إنشاء حساب مجاني</Link>
          <Link href="/login">تسجيل الدخول</Link>
        </div>
      </section>

      <section id="sections" className="ath-home-discovery ath-home-sections section-block" aria-labelledby="ath-home-sections-title">
        <div className="ath-home-section-heading">
          <div>
            <span className="eyebrow">تصفح حسب اهتمامك</span>
            <h2 id="ath-home-sections-title">أبواب التراث العلمي</h2>
            <p>اختر القسم الذي تبحث عنه وانتقل مباشرة إلى مواده المنشورة.</p>
          </div>
          <Link href="/search" className="ath-home-text-link">البحث في جميع المواد ←</Link>
        </div>
        <div className="ath-home-section-grid">
          {SECTIONS.map((s) => (
            <Link className="ath-home-section-card" key={s.key} href={s.key==='articles'?'/clips?type=article':`/${s.key}`}>
              <span className="ath-home-section-symbol" aria-hidden="true">
                {({ audio: '♫', video: '▷', books: '▤', series: '۞', clips: '◉', fatwas: '؟', transcripts: '≡' } as Record<string, string>)[s.key] ?? '✦'}
              </span>
              <span className="ath-home-section-copy">
                <strong><T ar={s.title} en={({ audio: 'Audio lessons', video: 'Video lessons', books: 'Books & transcripts', series: 'Scholarly series', clips: 'Educational clips', fatwas: 'Fatwas' } as Record<string, string>)[s.key] || s.title} /></strong>
                <small><T ar={s.description} en={({ audio: 'Recorded lessons and lectures.', video: 'Recorded scholarly video lessons.', books: 'The digital library and written materials.', series: 'Lessons arranged in connected series.', clips: 'Short educational and reminder videos.', fatwas: 'Documented questions and answers.' } as Record<string, string>)[s.key] || s.description} /></small>
              </span>
              <span className="ath-home-section-arrow" aria-hidden="true">←</span>
            </Link>
          ))}
        </div>
      </section>

      <section className="ath-home-fatwa fatwa-feature p81-fatwa-home">
        <div>
          <span className="eyebrow"><T ar="اسأل وابحث في التراث" en="Ask and explore the archive" /></span>
          <h2><T ar="تبحث عن إجابة شرعية موثقة؟" en="Looking for a documented scholarly answer?" /></h2>
          <p><T ar="ابحث في فتاوى الشيخ المنشورة أو أرسل سؤالك للمراجعة." en="Search published fatwas or submit your question for review." /></p>
          <Link href="/ask-fatwa" className="ath-home-secondary">أرسل سؤالك الشرعي ←</Link>
        </div>
        <form action="/fatwas" className="p81-fatwa-search">
          <input name="q" aria-label="سؤال الفتوى" placeholder="اكتب موضوع السؤال هنا" maxLength={200} required />
          <input type="hidden" name="sort" value="relevance" />
          <button className="archive-button"><T ar="ابحث في الفتاوى" en="Search fatwas" /></button>
        </form>
      </section>

      <RecentList/>

      {live && (
        <section className="ath-home-live">
          <div>
            <span className="eyebrow"><T ar="البث المباشر" en="Live stream" /></span>
            <h2>{live.title}</h2>
            <p>تابع البث والمواد المرتبطة به من صفحة البث المباشر.</p>
          </div>
          <Link href="/live">الانتقال إلى البث ←</Link>
        </section>
      )}

      <section className="ath-home-about">
        <div>
          <span className="eyebrow">عن المنصة</span>
          <h2>حفظ التراث العلمي وإتاحته للأجيال</h2>
          <p><T ar="مكتبة رقمية تجمع المواد العلمية والدعوية المنشورة وتتيح الوصول إليها." en="A digital library bringing together published scholarly and educational materials." /></p>
        </div>
        <Link href="/about">تعرّف على المنصة ←</Link>
      </section>

      {cats.length > 0 && (
        <section className="section-block ath-home-categories">
          <div className="ath-home-section-heading">
            <div><span className="eyebrow">مسارات معرفية</span><h2><T ar="التصنيفات العلمية" en="Scholarly categories" /></h2></div>
            <Link href="/search">جميع التصنيفات ←</Link>
          </div>
          <div className="c6-categories">
            {cats.map((c: { id: string; name: string; cover?: string | null }) => (
              <Link className="section-card" key={c.id} href={`/search?category=${c.id}`}>
                <Art kind="series" src={c.cover ?? undefined} />
                <div className="c6-card-body">{c.name}</div>
              </Link>
            ))}
          </div>
        </section>
      )}

      {courses.length>0&&<section className="section-block"><div className="archive-heading"><h2>الدورات العلمية</h2><Link href="/courses">جميع الدورات ←</Link></div><div className="course-grid">{courses.map(course=><CourseCard key={course.id} course={course}/>)}</div></section>}
      {keys.map((k) => {
        const i = SECTIONS.findIndex((s) => s.key === k);
        const s = SECTIONS[i];
        if (!s || !groups[i]?.rows?.length) return null;
        return (
          <section className="section-block ath-home-content-section" key={k}>
            <div className="archive-heading">
              <div>
                <span className="eyebrow">من أحدث الإضافات</span>
                <h2>{s.key === 'series'
                  ? <T ar="السلاسل العلمية" en="Scholarly series" />
                  : <T ar={`أحدث ${s.title}`} en={({ audio: 'Latest audio lessons', video: 'Latest video lessons', books: 'Latest books and transcripts', series: 'Latest scholarly series', clips: 'Latest educational clips', fatwas: 'Latest fatwas' } as Record<string, string>)[s.key] || 'Latest materials'} />}
                </h2>
              </div>
              <Link href={`/${k}`}><T ar="عرض جميع المواد ←" en="View all materials →" /></Link>
            </div>
            <Cards rows={groups[i].rows} media={visuals} />
          </section>
        );
      })}

      {popular.length > 0 && (
        <section className="section-block ath-home-content-section">
          <div className="archive-heading"><div><span className="eyebrow">اختيارات الزوار</span><h2><T ar="الأكثر مشاهدة" en="Most viewed" /></h2></div></div>
          <Cards rows={popular} media={visuals} />
        </section>
      )}

      <section className="ath-quick-tools">
        <div>
          <span>أداة للزائر</span>
          <h2>المسبحة الإلكترونية</h2>
          <p>تابع وردك واحفظ عدّادك على جهازك دون الحاجة إلى تسجيل حساب.</p>
          <Link href="/tasbeeh">افتح المسبحة ←</Link>
        </div>
        <span className="ath-quick-seal" aria-hidden="true">ذِكْر</span>
      </section>

      <div className="ath-home-bottom-actions">
        <Link href="/library">مكتبتي العلمية</Link>
        <Link href="/live">البث المباشر</Link>
        <InstallButton />
      </div>
    </main>
    <Footer />
  </>
);
}