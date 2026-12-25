import type { ReactNode } from 'react';
import Link from 'next/link';
import Image from 'next/image';
import { Brand } from '@athari/shared/brand';
import { ThemeToggle } from '@athari/shared/theme-toggle';
import './auth.css';
export function AuthFrame({title,children}:{title:string;children:ReactNode}) {
 return <main className="admin-auth-stage" id="main">
  <div className="admin-auth-card">
   <aside className="admin-auth-visual">
    <div className="admin-auth-brand"><Brand/></div>
    <div className="admin-auth-portrait"><Image src="/sheikh-imam-home.webp" alt="تراث الشيخ إمام بن علي الأثري" fill sizes="(max-width:800px) 190px, 300px" priority /></div>
    <span className="admin-auth-kicker">بوابة إدارة التراث العلمي</span>
    <h2>إدارة دقيقة، ونشر علمي موثوق</h2>
    <p>مساحة مخصصة للمشرفين المعتمدين لإدارة الكتب والدروس والفتاوى والمواد العلمية.</p>
    <span className="admin-auth-watermark" aria-hidden="true">۞</span>
   </aside>
   <section className="admin-auth-form-panel">
    <div className="admin-auth-toolbar"><Link href="https://imam-alathri.cc">العودة إلى الموقع ←</Link><ThemeToggle/></div>
    <div className="admin-auth-heading"><span>تسجيل آمن للمشرفين</span><h1>{title}</h1><p>ادخل بيانات حسابك الإداري. قد يُطلب منك التحقق الثنائي لحماية المنصة.</p></div>
    {children}
    <div className="admin-auth-bottom">تراث الشيخ إمام بن علي الأثري — لوحة الإدارة</div>
   </section>
  </div>
 </main>;
}
