import Link from 'next/link';
import { Brand } from '@athari/shared/brand';
import { ThemeToggle } from '@athari/shared/theme-toggle';
import { identity, identityArt } from '../lib/identity';
import { DEVELOPER, resolveNavigation } from '@athari/shared';
import { archive } from '../lib/archive';
import { supabase } from '../lib/supabase';
import { SiteMenu } from './site-menu';



export async function Header() {
  const [client, branding, navigation, biography, categoryResult] = await Promise.all([supabase(), identityArt(), archive().from('site_settings').select('value').eq('key','navigation_settings').eq('is_public',true).maybeSingle(), archive().from('site_settings').select('value').eq('key','biography').eq('is_public',true).maybeSingle(), archive().from('categories').select('id,name').order('name').limit(24)]);
  const bioValue=biography.data?.value;
  const bioFields=['introduction','early_life','teachers','writings','credentials','activities'];
  const bioRecord=bioValue&&typeof bioValue==='object'?bioValue as Record<string,unknown>:{};
  const hasBiography=!biography.error&&bioFields.some(key=>typeof bioRecord[key]==='string'&&String(bioRecord[key]).trim());
  const primaryLinks = resolveNavigation(navigation.error ? null : navigation.data?.value).filter(link=>link.href!=='/biography'||hasBiography);
  const menuCategories=categoryResult.error?[]:(categoryResult.data??[]).map(item=>({id:String(item.id),name:String(item.name)}));
  const { data: { user } } = await client.auth.getUser();
  const profile = user
    ? (await client.from('profiles').select('display_name').eq('id', user.id).maybeSingle()).data
    : null;
  const unreadResult = user
    ? await client.from('user_notifications').select('id',{count:'exact',head:true}).eq('user_id',user.id).is('read_at',null)
    : null;
  const unreadCount = unreadResult?.error ? 0 : (unreadResult?.count ?? 0);
  const name = profile?.display_name?.trim()
    || (typeof user?.user_metadata?.full_name === 'string' ? user.user_metadata.full_name.trim() : '');

  return <>
    <a className="skip" href="#main">انتقل إلى المحتوى</a>
    <header className="site-header site-header--premium">
      <div className="shell site-header__inner">
        <SiteMenu links={primaryLinks} categories={menuCategories} />
        <Link className="site-brand-link" href="/" aria-label="الصفحة الرئيسية">
          {branding.logo
            ? <span className="brand brand--premium"><span className="p11-logo" style={{ backgroundImage: `url(${JSON.stringify(branding.logo)})` }} aria-hidden="true"/><span>{branding.name}</span></span>
            : branding.name === 'تراث الشيخ إمام بن علي الأثري'
              ? <Brand />
              : <span className="brand brand--premium"><span className="brand-mark" aria-hidden="true">✦</span><span>{branding.name}</span></span>}
        </Link>
        <div className="site-header__tools">
          <nav className="site-header__quick" aria-label="روابط سريعة">
          <Link href="/search">البحث</Link>
          {user
            ? <><Link href="/notifications">إشعاراتي{unreadCount>0?` (${unreadCount})`:``}</Link><Link href="/account">{name ? `مرحبًا، ${name}` : 'حسابي'}</Link></>
            : <Link href="/login">تسجيل الدخول</Link>}
          </nav>
          <ThemeToggle />
        </div>
      </div>
    </header>
  </>;
}

export async function Footer() {
  const branding = await identity();
  const socialLabels: Record<string, string> = {
    youtube: 'YouTube',
    facebook: 'Facebook',
    telegram: 'Telegram',
    website: 'الموقع المرتبط',
  };

  return <footer className="footer site-footer--premium">
    <div className="shell site-footer__grid">
      <div className="site-footer__identity">
        <span className="site-footer__eyebrow">مكتبة علمية رقمية</span>
        <h2>{branding.name}</h2>
        <p>{branding.description}</p>
        <span className="site-footer__developer">{DEVELOPER}</span>
      </div>
      <nav className="site-footer__links" aria-label="روابط المنصة">
        <h3>استكشف المنصة</h3>
        <Link href="/books">الكتب</Link>
        <Link href="/transcripts">التفريغات النصية</Link>
        <Link href="/audio">الدروس الصوتية</Link>
        <Link href="/video">الدروس المرئية</Link>
        <Link href="/series">السلاسل العلمية</Link>
        <Link href="/fatwas">الفتاوى</Link>
      </nav>
      <nav className="site-footer__links" aria-label="المعلومات والسياسات">
        <h3>معلومات</h3>
        <Link href="/about">عن المنصة</Link>
        <Link href="/contact">التواصل</Link>
        <Link href="/help">المساعدة</Link>
        <Link href="/privacy">سياسة الخصوصية</Link>
        <Link href="/terms">شروط الاستخدام</Link>
        <Link href="/copyright">حقوق المحتوى</Link>
      </nav>
      <div className="site-footer__links">
        <h3>تابع المنصة</h3>
        <a href={`tel:${branding.support_phone.replace(/[^+0-9]/g, '')}`}>الدعم الفني: <span dir="ltr">{branding.support_phone}</span></a>
        <div className="site-footer__social">
          {Object.entries(branding.links).map(([key, url]) => socialLabels[key] && url
            ? <a key={key} href={url} target="_blank" rel="noopener noreferrer">{socialLabels[key]}</a>
            : null)}
        </div>
        <Link className="site-footer__library-link" href="/library">افتح مكتبتي الشخصية</Link>
      </div>
    </div>
    <div className="shell site-footer__bottom">
      <span>حقوق المحتوى لأصحابها، وتُحفظ نسبته إلى مصادره.</span>
      <span>© {new Date().getFullYear()} {branding.name}</span>
    </div>
  </footer>;
}
