'use client';

import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { useEffect, useRef, useState, useSyncExternalStore, type FormEvent } from 'react';
import {
  Award,
  Bell,
  Bookmark,
  BookOpen,
  Calendar,
  ChevronDown,
  ChevronLeft,
  ClipboardCheck,
  Clock,
  Film,
  FileText,
  GraduationCap,
  Headphones,
  HelpCircle,
  Home,
  Layers,
  LifeBuoy,
  LogIn,
  Megaphone,
  Menu,
  MessageSquareQuote,
  Newspaper,
  PanelRightClose,
  PanelRightOpen,
  Radio,
  Search,
  Settings,
  Star,
  TrendingUp,
  User,
  UserPlus,
  Video,
  X,
} from 'lucide-react';
import { ThemeToggle } from '@athari/shared/theme-toggle';

export type NavItem = {
  href: string;
  label: string;
  icon: string;
  authOnly?: boolean;
};

export type NavGroup = {
  id: string;
  label: string;
  defaultOpen?: boolean;
  authOnly?: boolean;
  items: NavItem[];
};

export type NotificationPreview = {
  id: string;
  notification_type: string;
  title: string;
  body: string;
  href: string;
  created_at: string;
  read_at: string | null;
};

const GROUPS: NavGroup[] = [
  {
    id: 'main',
    label: 'الرئيسية',
    defaultOpen: true,
    items: [
      { href: '/', label: 'الرئيسية', icon: 'home' },
      { href: '/latest', label: 'آخر الإضافات', icon: 'clock' },
      { href: '/featured', label: 'المحتوى المميز', icon: 'star' },
    ],
  },
  {
    id: 'library',
    label: 'المكتبة العلمية',
    defaultOpen: true,
    items: [
      { href: '/books', label: 'الكتب والمؤلفات', icon: 'book' },
      { href: '/transcripts', label: 'التفريغات والنصوص', icon: 'file' },
      { href: '/fatwas', label: 'الفتاوى المنشورة', icon: 'fatwa' },
      { href: '/articles', label: 'المقالات العلمية', icon: 'article' },
    ],
  },
  {
    id: 'lessons',
    label: 'الدروس والمحاضرات',
    defaultOpen: true,
    items: [
      { href: '/video', label: 'الدروس المرئية', icon: 'video' },
      { href: '/audio', label: 'الدروس الصوتية', icon: 'audio' },
      { href: '/series', label: 'السلاسل العلمية', icon: 'series' },
      { href: '/clips', label: 'المقاطع المختارة', icon: 'clip' },
      { href: '/live', label: 'البث المباشر', icon: 'live' },
    ],
  },
  {
    id: 'education',
    label: 'التعليم',
    defaultOpen: true,
    items: [
      { href: '/courses', label: 'الدورات التعليمية', icon: 'courses' },
      { href: '/assessments', label: 'الاختبارات والامتحانات', icon: 'exams' },
      { href: '/certificates', label: 'شهاداتي وإنجازاتي', icon: 'award', authOnly: true },
      { href: '/calendar', label: 'التقويم التعليمي', icon: 'calendar' },
    ],
  },
  {
    id: 'interaction',
    label: 'التفاعل',
    defaultOpen: false,
    items: [
      { href: '/ask-fatwa', label: 'إرسال سؤال أو فتوى', icon: 'ask' },
      { href: '/notifications', label: 'إشعاراتي', icon: 'bell', authOnly: true },
      { href: '/library', label: 'المحفوظات والمفضلة', icon: 'bookmark', authOnly: true },
      { href: '/announcements', label: 'الإعلانات الرسمية', icon: 'megaphone' },
      { href: '/help', label: 'مركز المساعدة', icon: 'support' },
    ],
  },
  {
    id: 'account',
    label: 'الحساب',
    defaultOpen: false,
    authOnly: true,
    items: [
      { href: '/account', label: 'الملف الشخصي', icon: 'user', authOnly: true },
      { href: '/student', label: 'متابعة التعلم', icon: 'progress', authOnly: true },
      { href: '/account#settings', label: 'إعدادات الحساب', icon: 'settings', authOnly: true },
    ],
  },
];

function NavIcon({ name, size = 18 }: { name: string; size?: number }) {
  const props = { size, strokeWidth: 1.85, 'aria-hidden': true as const };
  switch (name) {
    case 'home': return <Home {...props} />;
    case 'clock': return <Clock {...props} />;
    case 'star': return <Star {...props} />;
    case 'book': return <BookOpen {...props} />;
    case 'file': return <FileText {...props} />;
    case 'fatwa': return <MessageSquareQuote {...props} />;
    case 'article': return <Newspaper {...props} />;
    case 'video': return <Video {...props} />;
    case 'audio': return <Headphones {...props} />;
    case 'series': return <Layers {...props} />;
    case 'clip': return <Film {...props} />;
    case 'live': return <Radio {...props} />;
    case 'courses': return <GraduationCap {...props} />;
    case 'exams': return <ClipboardCheck {...props} />;
    case 'award': return <Award {...props} />;
    case 'calendar': return <Calendar {...props} />;
    case 'ask': return <HelpCircle {...props} />;
    case 'bell': return <Bell {...props} />;
    case 'bookmark': return <Bookmark {...props} />;
    case 'megaphone': return <Megaphone {...props} />;
    case 'support': return <LifeBuoy {...props} />;
    case 'user': return <User {...props} />;
    case 'progress': return <TrendingUp {...props} />;
    case 'settings': return <Settings {...props} />;
    default: return <BookOpen {...props} />;
  }
}

const subscribeSidebar = () => () => {}; const sidebarGroupsSnapshot = () => JSON.stringify(readInitialGroups()); const defaultGroupsSnapshot = () => JSON.stringify(Object.fromEntries(GROUPS.map(g => [g.id, g.defaultOpen ?? true]))); const defaultCollapsed = () => false;
function readInitialCollapsed(): boolean {
  if (typeof document !== 'undefined') {
    return document.documentElement.dataset.sidebar === 'collapsed';
  }
  return false;
}

function readInitialGroups(): Record<string, boolean> {
  const defaults: Record<string, boolean> = {};
  for (const g of GROUPS) defaults[g.id] = g.defaultOpen ?? true;
  if (typeof window === 'undefined') return defaults;
  try {
    const raw = localStorage.getItem('athari-sidebar-groups');
    if (raw) {
      const parsed = JSON.parse(raw) as Record<string, unknown>;
      for (const g of GROUPS) {
        if (typeof parsed[g.id] === 'boolean') defaults[g.id] = parsed[g.id] as boolean;
      }
    }
  } catch {
    // keep defaults
  }
  return defaults;
}

export function PlatformSidebarShell({
  brandName,
  logoUrl,
  signedIn,
  userName,
  initialUnread,
  initialNotifications,
  registrationOpen,
}: {
  brandName: string;
  logoUrl?: string;
  signedIn: boolean;
  userName: string;
  initialUnread: number;
  initialNotifications: NotificationPreview[];
  registrationOpen: boolean;
}) {
  const pathname = usePathname();
  const router = useRouter();
  const storedCollapsed = useSyncExternalStore(subscribeSidebar, readInitialCollapsed, defaultCollapsed);
  const [collapsedOverride, setCollapsed] = useState<boolean | null>(null);
  const collapsed = collapsedOverride ?? storedCollapsed;
  const [mobileOpen, setMobileOpen] = useState(false);
  const storedGroups = useSyncExternalStore(subscribeSidebar, sidebarGroupsSnapshot, defaultGroupsSnapshot);
  const [groupsOverride, setOpenGroups] = useState<Record<string, boolean> | null>(null);
  const openGroups = groupsOverride ?? (JSON.parse(storedGroups) as Record<string, boolean>);
  const [searchQuery, setSearchQuery] = useState('');
  const [bellOpen, setBellOpen] = useState(false);
  const [unread, setUnread] = useState(initialUnread);
  const [notifications, setNotifications] = useState<NotificationPreview[]>(initialNotifications);
  const bellRef = useRef<HTMLDivElement>(null);
  const [previousPathname, setPreviousPathname] = useState(pathname);
  if (previousPathname !== pathname) { setPreviousPathname(pathname); setMobileOpen(false); setBellOpen(false); }
  const [previousInitial, setPreviousInitial] = useState({ unread: initialUnread, notifications: initialNotifications });
  if (previousInitial.unread !== initialUnread || previousInitial.notifications !== initialNotifications) { setPreviousInitial({ unread: initialUnread, notifications: initialNotifications }); setUnread(initialUnread); setNotifications(initialNotifications); }

  useEffect(() => {
    if (!mobileOpen && !bellOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setMobileOpen(false);
        setBellOpen(false);
      }
    };
    const onClick = (e: MouseEvent) => {
      if (bellOpen && bellRef.current && !bellRef.current.contains(e.target as Node)) {
        setBellOpen(false);
      }
    };
    window.addEventListener('keydown', onKey);
    window.addEventListener('mousedown', onClick);
    return () => {
      window.removeEventListener('keydown', onKey);
      window.removeEventListener('mousedown', onClick);
    };
  }, [mobileOpen, bellOpen]);

  // Periodic background refresh for unread notifications every 60s when signed in
  useEffect(() => {
    if (!signedIn) return;
    const timer = setInterval(async () => {
      try {
        const res = await fetch('/api/notifications', { cache: 'no-store' });
        if (!res.ok) return;
        const data = (await res.json()) as { unread?: number; items?: NotificationPreview[] };
        if (typeof data.unread === 'number') setUnread(data.unread);
        if (Array.isArray(data.items)) setNotifications(data.items);
      } catch {
        // silent network fallback
      }
    }, 60000);
    return () => clearInterval(timer);
  }, [signedIn]);

  function toggleCollapse() {
    const next = !collapsed;
    setCollapsed(next);
    document.documentElement.dataset.sidebar = next ? 'collapsed' : 'expanded';
    try { localStorage.setItem('athari-sidebar-collapsed', next ? '1' : '0'); } catch { /* ignore */ }
  }

  function toggleGroup(id: string) {
    const next = { ...openGroups, [id]: !openGroups[id] };
    setOpenGroups(next);
    try { localStorage.setItem('athari-sidebar-groups', JSON.stringify(next)); } catch { /* ignore */ }
  }

  function handleSearch(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const q = searchQuery.trim();
    router.push(q ? `/search?q=${encodeURIComponent(q)}` : '/search');
  }

  async function markOneRead(id: string) {
    setNotifications(prev => prev.map(n => (n.id === id ? { ...n, read_at: new Date().toISOString() } : n)));
    setUnread(prev => Math.max(0, prev - 1));
    try {
      await fetch('/api/notifications', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ id }),
      });
    } catch { /* ignore */ }
  }

  async function markAllRead() {
    setNotifications(prev => prev.map(n => ({ ...n, read_at: n.read_at ?? new Date().toISOString() })));
    setUnread(0);
    try {
      await fetch('/api/notifications', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ all: true }),
      });
    } catch { /* ignore */ }
  }

  const isActive = (href: string) => {
    const base = href.split('#')[0];
    if (base === '/') return pathname === '/';
    return pathname === base || pathname.startsWith(base + '/');
  };

  return (
    <>
      <header className="edu-topbar">
        <div className="edu-topbar__inner">
          <div className="edu-topbar__start">
            <button
              type="button"
              className="edu-icon-btn edu-mobile-only"
              onClick={() => setMobileOpen(true)}
              aria-label="فتح القائمة الجانبية"
              aria-expanded={mobileOpen}
            >
              <Menu size={20} />
            </button>
            <button
              type="button"
              className="edu-icon-btn edu-desktop-only"
              onClick={toggleCollapse}
              aria-label={collapsed ? 'توسيع القائمة الجانبية' : 'طي القائمة الجانبية'}
              aria-pressed={collapsed}
            >
              {collapsed ? <PanelRightOpen size={20} /> : <PanelRightClose size={20} />}
            </button>
            <Link className="edu-topbar__brand" href="/">
              {logoUrl ? (
                <span className="edu-brand-logo" style={{ backgroundImage: `url(${JSON.stringify(logoUrl)})` }} aria-hidden="true" />
              ) : (
                <span className="edu-brand-badge" aria-hidden="true">✦</span>
              )}
              <span className="edu-brand-title">{brandName}</span>
            </Link>
          </div>

          <form className="edu-topbar__search" onSubmit={handleSearch} role="search">
            <Search size={16} className="edu-search-icon" aria-hidden="true" />
            <input
              type="search"
              value={searchQuery}
              onChange={e => setSearchQuery(e.target.value)}
              placeholder="ابحث في الكتب والدروس والفتاوى والدورات..."
              aria-label="البحث الشامل"
              maxLength={200}
            />
          </form>

          <div className="edu-topbar__actions">
            <ThemeToggle />
            {signedIn && (
              <div className="edu-bell-wrap" ref={bellRef}>
                <button
                  type="button"
                  className="edu-icon-btn edu-bell-btn"
                  onClick={() => setBellOpen(o => !o)}
                  aria-label={`الإشعارات${unread > 0 ? ` (${unread} غير مقروء)` : ''}`}
                  aria-expanded={bellOpen}
                >
                  <Bell size={19} />
                  {unread > 0 && <span className="edu-bell-badge">{unread > 99 ? '99+' : unread}</span>}
                </button>
                {bellOpen && (
                  <div className="edu-bell-dropdown" role="region" aria-label="آخر الإشعارات">
                    <div className="edu-bell-dropdown__head">
                      <strong>الإشعارات ({unread})</strong>
                      {unread > 0 && (
                        <button type="button" className="edu-text-btn" onClick={() => void markAllRead()}>
                          تحديد الكل كمقروء
                        </button>
                      )}
                    </div>
                    <div className="edu-bell-dropdown__list">
                      {notifications.length ? (
                        notifications.map(n => (
                          <div key={n.id} className={`edu-bell-item${n.read_at ? '' : ' is-unread'}`}>
                            <Link href={n.href} onClick={() => { if (!n.read_at) void markOneRead(n.id); setBellOpen(false); }}>
                              <strong>{n.title}</strong>
                              {n.body && <p>{n.body}</p>}
                              <small>{new Date(n.created_at).toLocaleString('ar-EG')}</small>
                            </Link>
                            {!n.read_at && (
                              <button type="button" className="edu-mark-read-dot" title="تحديد كمقروء" aria-label="تحديد كمقروء" onClick={() => void markOneRead(n.id)} />
                            )}
                          </div>
                        ))
                      ) : (
                        <p className="edu-bell-empty">لا توجد إشعارات جديدة حاليًا.</p>
                      )}
                    </div>
                    <div className="edu-bell-dropdown__foot">
                      <Link href="/notifications" onClick={() => setBellOpen(false)}>عرض جميع الإشعارات</Link>
                      <Link href="/notifications#preferences" onClick={() => setBellOpen(false)}>الإعدادات</Link>
                    </div>
                  </div>
                )}
              </div>
            )}

            {signedIn ? (
              <Link className="edu-account-pill" href="/student" title="لوحة الطالب">
                <User size={16} aria-hidden="true" />
                <span>{userName ? `مرحبًا، ${userName}` : 'حسابي'}</span>
              </Link>
            ) : (
              <div className="edu-auth-pills">
                <Link className="edu-btn edu-btn--outline" href="/login">
                  <LogIn size={16} aria-hidden="true" />
                  <span>دخول</span>
                </Link>
                {registrationOpen && (
                  <Link className="edu-btn edu-btn--primary" href="/register">
                    <UserPlus size={16} aria-hidden="true" />
                    <span>حساب جديد</span>
                  </Link>
                )}
              </div>
            )}
          </div>
        </div>
      </header>

      {mobileOpen && <div className="edu-sidebar-backdrop" onClick={() => setMobileOpen(false)} aria-hidden="true" />}

      <aside
        className={`athari-sidebar${collapsed ? ' is-collapsed' : ''}${mobileOpen ? ' is-mobile-open' : ''}`}
        aria-label="القائمة الجانبية للمنصة"
      >
        <div className="athari-sidebar__head">
          <Link href="/" className="athari-sidebar__logo">
            {logoUrl ? (
              <span className="edu-brand-logo" style={{ backgroundImage: `url(${JSON.stringify(logoUrl)})` }} aria-hidden="true" />
            ) : (
              <span className="edu-brand-badge" aria-hidden="true">✦</span>
            )}
            <span className="athari-sidebar__brand-text">{brandName}</span>
          </Link>
          <button type="button" className="edu-icon-btn edu-mobile-only" onClick={() => setMobileOpen(false)} aria-label="إغلاق القائمة">
            <X size={20} />
          </button>
        </div>

        <nav className="athari-sidebar__nav">
          {GROUPS.map(group => {
            if (group.authOnly && !signedIn) return null;
            const visibleItems = group.items.filter(item => !item.authOnly || signedIn);
            if (!visibleItems.length) return null;
            const isOpen = openGroups[group.id] ?? true;

            return (
              <div className="athari-sidebar__group" key={group.id}>
                <button
                  type="button"
                  className="athari-sidebar__group-btn"
                  onClick={() => toggleGroup(group.id)}
                  aria-expanded={isOpen}
                >
                  <span className="athari-sidebar__group-label">{group.label}</span>
                  <ChevronDown size={15} className={`athari-sidebar__chevron${isOpen ? ' is-open' : ''}`} aria-hidden="true" />
                </button>

                {(isOpen || collapsed) && (
                  <ul className="athari-sidebar__list">
                    {visibleItems.map(item => {
                      const active = isActive(item.href);
                      return (
                        <li key={item.href}>
                          <Link
                            href={item.href}
                            className={`athari-sidebar__link${active ? ' is-active' : ''}`}
                            aria-current={active ? 'page' : undefined}
                            title={collapsed ? item.label : undefined}
                          >
                            <NavIcon name={item.icon} />
                            <span className="athari-sidebar__link-label">{item.label}</span>
                            {item.href === '/notifications' && unread > 0 && (
                              <span className="athari-sidebar__count">{unread}</span>
                            )}
                          </Link>
                        </li>
                      );
                    })}
                  </ul>
                )}
              </div>
            );
          })}
        </nav>

        <div className="athari-sidebar__foot">
          {signedIn ? (
            <Link href="/student" className="athari-sidebar__profile-card">
              <User size={18} />
              <div className="athari-sidebar__profile-meta">
                <strong>{userName || 'طالب علم'}</strong>
                <small>لوحة متابعة التعلم</small>
              </div>
              <ChevronLeft size={16} />
            </Link>
          ) : (
            <div className="athari-sidebar__guest-cta">
              <Link href="/login" className="edu-btn edu-btn--primary">تسجيل الدخول</Link>
              {registrationOpen && <Link href="/register" className="edu-btn edu-btn--outline">إنشاء حساب</Link>}
            </div>
          )}
        </div>
      </aside>
    </>
  );
}
