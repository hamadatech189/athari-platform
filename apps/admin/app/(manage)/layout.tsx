import type {ReactNode} from 'react';
import Link from 'next/link';
import {requireAdmin,can} from '../../lib/access';
import {logout} from '../auth-actions';
import {ThemeToggle} from '@athari/shared/theme-toggle';
import './manage.css';

export default async function Layout({children}:{children:ReactNode}){
 const identity=await requireAdmin();
 const {role,user,roleName}=identity;
 const links:[string,string,string?][]=[
  ['/secure-panel','لوحة المعلومات','dashboard.view'],
  ['/content','جميع المواد','content.view_all'],
  ['/audio','الصوتيات','content.manage.audio'],
  ['/video','المرئيات','content.manage.video'],
  ['/books','الكتب','content.manage.book'],
  ['/transcripts','التفريغات','content.manage.transcript'],
  ['/series','السلاسل','series.manage'],
  ['/clips','المقاطع','content.manage.clip'],
  ['/fatwas','الفتاوى','content.manage.fatwa'],
  ['/media','الوسائط','media.manage'],
  ['/categories','التصنيفات','taxonomy.manage'],
  ['/tags','الكلمات المفتاحية','taxonomy.manage'],
  ['/users','المستخدمون','users.view'],
  ['/administrators','فريق الإدارة','admins.manage'],
  ['/roles','الأدوار والصلاحيات','roles.manage'],
  ['/audit-logs','سجل النشاط','audit.view'],
  ['/settings','إعدادات العرض','settings.manage'],
  ...(role==='OWNER'?[['/operations','التشغيل والصيانة'] as [string,string]]:[])
 ];
 return <div className="manage-shell"><aside className="manage-nav"><strong>تراث الشيخ إمام بن علي الأثري</strong><p>{roleName}</p><small>{user.email}</small><nav aria-label="الإدارة">{links.filter(([, ,permission])=>!permission||can(identity,permission)).map(([href,name])=><Link key={href} href={href}>{name}</Link>)}</nav><ThemeToggle/><form action={logout}><button>تسجيل الخروج</button></form></aside><main className="manage-main">{children}</main></div>;
}
