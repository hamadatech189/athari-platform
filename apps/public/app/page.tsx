import {identityArt,identity,scholarProfileArt} from '../lib/identity';
import {publicMetadata} from '../lib/seo';
import Link from 'next/link';
import Image from 'next/image';
import {Header,Footer} from './site-chrome';
import {Cards} from './archive-ui';
import {SearchBox} from './search-box';
import {Art} from './art';
import {cardMedia} from '../lib/experience';
import {archive,list} from '../lib/archive';
import {PUBLIC_MAIN_LINKS,HOME_CONTENT_GROUPS} from '../lib/navigation';
import {T} from './components/language-ui';
export const dynamic="force-dynamic";
export async function generateMetadata(){const b=await identity();return publicMetadata('/',b.name,b.description);}
export default async function Home(){
 const db=await archive();
 const [branding,settings,scholar]=await Promise.all([identityArt(),db.from('site_settings').select('value').eq('key','homepage_sections').eq('is_public',true).maybeSingle(),scholarProfileArt()]);
 const configured:unknown=settings.data?.value;
 const keys=Array.isArray(configured)?new Set(configured.filter((key):key is string=>typeof key==='string')):null;
 // Admin preferences govern which material previews appear, but never change the five main sections.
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
          </div>
          <div className="ath-home-trustline" aria-label="مميزات المنصة">
            <span><i aria-hidden="true">✦</i> محتوى علمي منظم</span>
            <span><i aria-hidden="true">✦</i> وصول سهل للمواد</span>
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

      <nav id="sections" className="ath-home-shortcuts" aria-label="أقسام التراث العلمي">
        {PUBLIC_MAIN_LINKS.map(section=><Link key={section.href} href={section.href}><span aria-hidden="true">{section.symbol}</span><span>{section.label}</span></Link>)}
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