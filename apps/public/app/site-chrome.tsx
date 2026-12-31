import Link from 'next/link';
import { Brand } from '@athari/shared/brand';
import { ThemeToggle } from '@athari/shared/theme-toggle';
import { identityArt, visualTheme } from '../lib/identity';
import { DeveloperCredit } from '@athari/shared/ui';
import { supabase } from '../lib/supabase';
import { SiteDrawer } from './site-drawer';
import { AnnouncementSpotlight } from './announcement-spotlight';
import {PUBLIC_MAIN_LINKS} from '../lib/navigation';
import {PublicMainNavigation} from './public-main-navigation';
import {NotificationBell} from './notification-bell';

export async function Header() {
  const [c, branding, theme] = await Promise.all([supabase(), identityArt(), visualTheme()]);
  const { data: { user } } = await c.auth.getUser();
  const profile = user
    ? (await c.from('profiles').select('display_name').eq('id', user.id).maybeSingle()).data
    : null;
  const { data: announcements } = await c.rpc('active_announcements_v2');
  const name =
    profile?.display_name?.trim() ||
    (typeof user?.user_metadata?.full_name === 'string' ? user.user_metadata.full_name.trim() : '');

  return (
    <>
      <a className="skip" href="#main">انتقل إلى المحتوى</a>
      <header className="site-header ath-header">
      <AnnouncementSpotlight displayStyle={theme.announcement_style} announcements={(announcements ?? []) as { id: string; title: string; body: string | null; target_url: string | null; background_color: string | null; text_color: string | null; announcement_type?:string;dismissible?:boolean }[]} />
        <div className="shell header-row ath-header-row">
          <div className="ath-header-start">
            <SiteDrawer brandName={branding.name} isSignedIn={Boolean(user)} displayName={name} />
            <Link href="/" className="ath-brand-link" aria-label="الصفحة الرئيسية">
              {(branding.logo||branding.lightLogo||branding.darkLogo) ? (
                <span className="brand">
                  <span
                    className="p81-logo ath-light-logo"
                    style={{ backgroundImage: `url(${JSON.stringify(branding.lightLogo||branding.logo||branding.darkLogo)})` }}
                    aria-hidden="true"
                  />
                  <span className="p81-logo ath-dark-logo" style={{backgroundImage:"url("+JSON.stringify(branding.darkLogo||branding.logo||branding.lightLogo)+")"}} aria-hidden="true"/>
                  <span className="ath-brand-name">{branding.name}</span>
                </span>
              ) : branding.name === 'تراث الشيخ إمام بن علي الأثري' ? (
                <Brand />
              ) : (
                <span className="brand">
                  <span className="brand-mark" aria-hidden="true">✦</span>
                  <span className="ath-brand-name">{branding.name}</span>
                </span>
              )}
            </Link>
          </div>

          <div className="ath-header-actions" role="toolbar" aria-label="أدوات المنصة السريعة">
            <Link href="/search" className="ath-icon-btn" aria-label="البحث العلمي" title="البحث العلمي">
              <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                <circle cx="11" cy="11" r="7" />
                <path d="m20 20-3.5-3.5" />
              </svg>
            </Link>

            <NotificationBell client={c} userId={user?.id}/>

            <Link
              href={user ? '/account' : '/login'}
              className="ath-icon-btn ath-account-btn"
              aria-label={user ? `حسابي${name ? ` (${name})` : ''}` : 'تسجيل الدخول'}
              title={user ? `مرحبًا${name ? `، ${name}` : ''}` : 'تسجيل الدخول'}
            >
              <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
                <circle cx="12" cy="8" r="4" />
                <path d="M4 20c1.5-4 14.5-4 16 0" />
              </svg>
              <span className="ath-account-label">{user ? (name || 'حسابي') : 'دخول'}</span>
            </Link>

            <div className="ath-desktop-theme">
              <ThemeToggle />
            </div>
          </div>
        </div>
        <PublicMainNavigation links={PUBLIC_MAIN_LINKS}/>
      </header>

    </>
  );
}

export async function Footer() {
  const branding = await identityArt();
  return (
    <footer className="footer">
      <div className="shell ath-footer-layout">
        <div className="ath-footer-identity">{branding.name==='تراث الشيخ إمام بن علي الأثري'?<Brand/>:<strong>{branding.name}</strong>}<p>{branding.footer_text||branding.description}</p>{branding.official_email&&<a href={"mailto:"+branding.official_email}>{branding.official_email}</a>}</div>
        <nav aria-label="الأقسام الرئيسية" className="ath-footer-links">{PUBLIC_MAIN_LINKS.map(item=><Link key={item.href} href={item.href}>{item.label}</Link>)}</nav>
        <nav aria-label="سياسات المنصة" className="p81-social">
          <Link href="/privacy">سياسة الخصوصية</Link>
          <Link href="/terms">شروط الاستخدام</Link>
          <Link href="/copyright">حقوق المحتوى</Link>
          <Link href="/contact">التواصل</Link>
        </nav>
        <nav aria-label="روابط التواصل" className="p81-social">
          {Object.entries(branding.links).map(([key, url]) => (
            <a key={key} href={url} target="_blank" rel="noopener noreferrer">
              {({ youtube: 'YouTube', facebook: 'Facebook', telegram: 'Telegram', website: 'الموقع المرتبط' } as Record<string, string>)[key] || key}
            </a>
          ))}
        </nav>
        <div className="ath-footer-bottom"><span>{branding.copyright_text||branding.name+" — حقوق المحتوى لأصحابها."}</span><DeveloperCredit/></div>
      </div>
    </footer>
  );
}
