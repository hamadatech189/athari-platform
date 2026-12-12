import type {ReactNode} from 'react';
import Link from 'next/link';
import {requireAdmin} from '../../lib/access';
import {logout} from '../auth-actions';
import {ThemeToggle} from '@athari/shared/theme-toggle';
import './manage.css';
export default async function Layout({children}:{children:ReactNode}){const {role,user}=await requireAdmin();const links=[['/secure-panel','لوحة المعلومات'],['/content','جميع المواد'],['/audio','الصوتيات'],['/video','المرئيات'],['/books','الكتب'],['/transcripts','التفريغات'],['/series','السلاسل'],['/clips','المقاطع'],['/fatwas','الفتاوى'],['/media','الوسائط'],...(role==='OWNER'?[['/categories','التصنيفات'],['/tags','الكلمات المفتاحية'],['/users','المستخدمون'],['/administrators','المسؤولون'],['/audit-logs','سجل النشاط'],['/settings','إعدادات العرض'],['/operations','التشغيل والصيانة']]:[])];return <div className="manage-shell"><aside className="manage-nav"><strong>تراث الشيخ إمام بن علي الأثري</strong><p>{role==='OWNER'?'مالك المنصة':'مسؤول النشر'}</p><small>{user.email}</small><nav aria-label="الإدارة">{links.map(([href,name])=><Link key={href} href={href}>{name}</Link>)}</nav><ThemeToggle/><form action={logout}><button>تسجيل الخروج</button></form></aside><main className="manage-main">{children}</main></div>;}
