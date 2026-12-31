import {identityArt,identity,scholarProfileArt} from '../lib/identity';
import {publicMetadata} from '../lib/seo';
import Link from 'next/link';
import {ScholarPortrait} from './scholar-portrait';
import {SITE_NAME} from '@athari/shared';
import {BookOpen,Headphones,ScrollText,MessageCircleQuestion,UserRound,ArrowUpLeft,GraduationCap,ClipboardCheck} from 'lucide-react';
import {Header,Footer} from './site-chrome';
import {Cards} from './archive-ui';
import {SearchBox} from './search-box';
import {cardMedia} from '../lib/experience';
import {archive,list} from '../lib/archive';
import {PUBLIC_MAIN_LINKS,HOME_CONTENT_GROUPS} from '../lib/navigation';
import {T} from './components/language-ui';
const sectionIcons={'/about':UserRound,'/books':BookOpen,'/lessons':Headphones,'/clips':ScrollText,'/fatwas':MessageCircleQuestion,'/courses':GraduationCap,'/exams':ClipboardCheck};
export const dynamic="force-dynamic";
export async function generateMetadata(){const b=await identity();return publicMetadata('/',b.name,b.description);}
export default async function Home(){
 const db=await archive();
 const [branding,settings,scholar]=await Promise.all([identityArt(),db.from('site_settings').select('value').eq('key','homepage_sections').eq('is_public',true).maybeSingle(),scholarProfileArt()]);
 const configured:unknown=settings.data?.value;
 const keys=Array.isArray(configured)?new Set(configured.filter((key):key is string=>typeof key==='string')):null;
 // Admin preferences govern which material previews appear, but never change the approved main sections.
 const groups=await Promise.all(HOME_CONTENT_GROUPS.map(async group=>{
   const sources=await Promise.all(group.kinds.filter(source=>!keys||keys.has(source.key)).map(source=>list(source.kind,{},3)));
   const rows=sources.flatMap(source=>source.rows).sort((a,b)=>(b.published_at??'').localeCompare(a.published_at??'')).slice(0,3);
   return {...group,rows};
 }));
 const visuals=await cardMedia(groups.flatMap(group=>group.rows));
 return (
  <>
    <Header />
    <main id="main" className="shell ath-home">
      <section className="hero ath-home-hero" aria-labelledby="ath-home-title">
        <div className="ath-home-hero-copy">
          <span className="eyebrow ath-home-eyebrow">
            <T ar="منارة علمية لحفظ التراث ونشره" en="A scholarly home for preserving and sharing heritage" />
          </span>
          <h1 id="ath-home-title">{branding.name===SITE_NAME ? <><span className="heritage-title-prefix">مَنَصَّةُ تُرَاثِ الشَّيْخِ</span><span className="heritage-title-name">إِمَامِ بْنِ عَلِيٍّ الأَثَرِيِّ</span></> : branding.name}</h1>
          <div className="heritage-divider" aria-hidden="true"><span/>✦<span/></div>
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
          </div>
          <div className="ath-home-trustline" aria-label="مميزات المنصة">
            <span><i aria-hidden="true">✦</i> محتوى علمي منظم</span>
            <span><i aria-hidden="true">✦</i> وصول سهل للمواد</span>
          </div>
        </div>
        <div className="ath-home-portrait-wrap">
          <div className="ath-home-portrait">
            <ScholarPortrait src={scholar.portrait||branding.hero||"/sheikh-imam-home.webp"} alt="صورة الشيخ إمام بن علي الأثري" priority className="ath-home-portrait-image"/>
          </div>
          <div className="ath-home-portrait-caption">
            <span>التَّرَاثُ العِلْمِيُّ وَالدَّعَوِيُّ</span>
            <strong>عِلْمٌ يُحْفَظُ، وَأَثَرٌ يُنْشَرُ</strong>
          </div>
          <span className="ath-home-ornament" aria-hidden="true">۞</span>
        </div>
      </section>

      <section className="heritage-section-intro"><span className="eyebrow">تَصَفَّحِ التُّرَاثَ</span><h2>أبواب المعرفة</h2><p>انتقل إلى القسم الذي تبحث عنه، من التعريف بالشيخ إلى مؤلفاته ودروسه وفتاواه.</p></section>
      <nav id="sections" className="ath-home-shortcuts" aria-label="أقسام التراث العلمي">
        {PUBLIC_MAIN_LINKS.map((section,i)=>{const Icon=sectionIcons[section.href];return <Link key={section.href} href={section.href}><span className="heritage-shortcut-icon"><Icon size={27} strokeWidth={1.5} aria-hidden="true"/></span><span className="heritage-shortcut-copy"><small>{(i+1).toLocaleString('ar-EG',{minimumIntegerDigits:2})}</small><strong>{section.label}</strong><span>{section.description}</span></span><ArrowUpLeft className="heritage-shortcut-arrow" size={18} aria-hidden="true"/></Link>})}
      </nav>

      {(
        <section className="home-scholar section-block" aria-labelledby="home-scholar-title"><div className="home-scholar-crest" aria-hidden="true">۞</div>
          <div className="home-scholar-photo"><ScholarPortrait src={scholar.portrait||"/sheikh-imam-home.webp"} alt="الشيخ إمام بن علي الأثري" className="home-scholar-img" sizes="(max-width:760px) 65vw, 280px"/></div>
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

      {groups.map(group=>group.rows.length>0 && (
        <section className="section-block ath-home-content-section" key={group.href}>
          <div className="archive-heading">
            <div><span className="eyebrow">من أحدث الإضافات</span><h2>{group.label}</h2></div>
            <Link href={group.href}>عرض جميع المواد ←</Link>
          </div>
          <Cards rows={group.rows} media={visuals}/>
        </section>
      ))}
    </main>
    <Footer />
  </>
);
}