import type { ReactNode } from 'react';
import Image from 'next/image';
import Link from 'next/link';
import { Brand } from '@athari/shared/brand';
import { ThemeToggle } from '@athari/shared/theme-toggle';
import './auth.css';

const SUPPORT_PHONE = '01011439841';
const SUPPORT_WA = '201011439841';

export function AuthFrame({ title, subtitle, children }: { title: string; subtitle?: string; children: ReactNode }) {
  return (
    <main className="auth-stage" id="main">
      <div className="auth-card">
        {/* الجانب البصري: صورة الشيخ والهوية */}
        <aside className="auth-visual" aria-label="هوية منصة تراث الشيخ إمام بن علي الأثري">
          <div className="auth-visual-top">
            <Link href="/" className="auth-brand-link">
              <Brand />
            </Link>
          </div>

          <div className="auth-portrait-wrap">
            <Image width={260} height={260} sizes="260px" loading="eager"
              src="/sheikh-imam.webp"
              alt="صورة الشيخ إمام بن علي الأثري"
              className="auth-portrait"
            />
          </div>

          <div className="auth-visual-copy">
            <p className="auth-eyebrow">منصة علمية وتعليمية وتراث رقمي</p>
            <h2>تراث الشيخ إمام بن علي الأثري</h2>
            <p className="auth-desc">
              مكتبة علمية تجمع الكتب والدروس الصوتية والمرئية والفتاوى، وتُيسّر الوصول إلى تراث الشيخ ومتابعة القراءة والاستماع.
            </p>
          </div>

          <div className="auth-support-box">
            <span>الدعم الفني:</span>
            <a href={`tel:${SUPPORT_PHONE}`} dir="ltr" className="auth-support-link">{SUPPORT_PHONE}</a>
            <a
              href={`https://wa.me/${SUPPORT_WA}`}
              target="_blank"
              rel="noopener noreferrer"
              className="auth-wa-pill"
            >
              واتساب مباشر
            </a>
          </div>
        </aside>

        {/* جانب النموذج */}
        <section className="auth-panel-body">
          <div className="auth-panel-head">
            <Link href="/" className="auth-back-home">← الرئيسية</Link>
            <ThemeToggle />
          </div>

          <div className="auth-heading">
            <h1>{title}</h1>
            {subtitle ? <p className="auth-subtitle">{subtitle}</p> : null}
          </div>

          {children}

          <footer className="auth-panel-foot">
            <nav aria-label="روابط قانونية ودعم" className="auth-legal-links">
              <Link href="/privacy">سياسة الخصوصية</Link>
              <Link href="/terms">شروط الاستخدام</Link>
              <Link href="/contact">الدعم الفني</Link>
            </nav>
            <p className="auth-foot-phone">
              للمساعدة: <a href={`tel:${SUPPORT_PHONE}`} dir="ltr">{SUPPORT_PHONE}</a>
            </p>
          </footer>
        </section>
      </div>
    </main>
  );
}
