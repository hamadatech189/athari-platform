import type { ReactNode } from 'react';
import Link from 'next/link';
import { Brand } from '@athari/shared/brand';
import { ShieldCheck, LibraryBig, LockKeyhole } from 'lucide-react';
import { ThemeToggle } from '@athari/shared/theme-toggle';
import { DeveloperCredit } from '@athari/shared/ui';
import './auth.css';
import '@athari/shared/heritage-edition.css';
export function AuthFrame({title,children}:{title:string;children:ReactNode}){
 return <main className="admin-auth-stage admin-auth-compact-stage" id="main">
  <div className="admin-auth-card admin-auth-compact-card">
   <aside className="edition-auth-aside" aria-hidden="true">
    <span className="edition-auth-monogram"><ShieldCheck size={36}/></span>
    <span className="edition-auth-kicker">مَنَصَّةُ تُرَاثِ الشَّيْخِ إِمَامِ بْنِ عَلِيٍّ الأَثَرِيِّ</span>
    <strong>مساحة إدارة<br/>موثوقة ومنظمة</strong>
    <span className="edition-auth-rule"/>
    <p>للمسؤولين المعتمدين فقط.</p><div className="auth-aside-features"><span><LibraryBig size={20}/> تنظيم التراث والتعليم</span><span><LockKeyhole size={20}/> دخول إداري محمي بالتحقق الثنائي</span></div>
   </aside>
   <section className="admin-auth-form-panel">
    <div className="admin-auth-toolbar">
     <Link href="https://imam-alathri.cc" className="admin-auth-compact-brand" aria-label="الموقع العام"><Brand/></Link>
     <ThemeToggle/>
    </div>
    <div className="admin-auth-heading"><span>لوحة الإدارة</span><h1>{title}</h1></div>
    {children}
    <div className="admin-auth-bottom"><Link href="https://imam-alathri.cc">العودة إلى الموقع العام</Link><DeveloperCredit/></div>
   </section>
  </div>
 </main>;
}
