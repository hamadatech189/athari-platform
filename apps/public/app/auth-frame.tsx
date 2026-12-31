import type { ReactNode } from 'react';
import Link from 'next/link';
import { Brand } from '@athari/shared/brand';
import { BookOpen, GraduationCap, ShieldCheck } from 'lucide-react';
import { ThemeToggle } from '@athari/shared/theme-toggle';
import { DeveloperCredit } from '@athari/shared/ui';
import './auth.css';
import '@athari/shared/heritage-edition.css';

export function AuthFrame({title,subtitle,children,variant="form"}:{title:string;subtitle?:string;children:ReactNode;variant?:"form"|"account"}){
 return <main className="auth-stage auth-compact-stage" id="main">
  <div className={`auth-card auth-compact-card${variant==="account"?" edition-account-card":""}`}>
   {variant==="form"&&<aside className="edition-auth-aside" aria-hidden="true">
    <span className="edition-auth-monogram"><BookOpen size={36}/></span>
    <span className="edition-auth-kicker">مَنَصَّةُ تُرَاثِ الشَّيْخِ إِمَامِ بْنِ عَلِيٍّ الأَثَرِيِّ</span>
    <strong>العلم أمانة<br/>والأثر باقٍ</strong>
    <span className="edition-auth-rule"/>
    <p>منصة لحفظ التراث العلمي والدعوي ونشره.</p><div className="auth-aside-features"><span><GraduationCap size={20}/> الدورات والاختبارات العلمية</span><span><ShieldCheck size={20}/> حسابك ومحتواك في مكان واحد</span></div>
   </aside>}
   <section className="auth-panel-body">
    <div className="auth-panel-head">
     <Link href="/" className="auth-compact-brand" aria-label="الصفحة الرئيسية"><Brand/></Link>
     <ThemeToggle/>
    </div>
    <div className="auth-heading"><h1>{title}</h1>{subtitle&&<p className="auth-subtitle">{subtitle}</p>}</div>
    {children}
    <footer className="auth-panel-foot">
     <Link href="/">العودة للموقع</Link>
     <nav aria-label="روابط المساعدة" className="auth-legal-links">
      <Link href="/privacy">الخصوصية</Link><Link href="/terms">الشروط</Link><Link href="/contact">الدعم الفني</Link>
     </nav>
     <DeveloperCredit/>
    </footer>
   </section>
  </div>
 </main>;
}
