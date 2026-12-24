import type {ReactNode} from 'react';
import {requireAdmin,can} from '../../lib/access';
import {logout} from '../auth-actions';
import {ThemeToggle} from '@athari/shared/theme-toggle';
import {AdminNavigation} from './admin-navigation';
import './manage.css';

export default async function Layout({children}:{children:ReactNode}){
 const identity=await requireAdmin();
 const {role,user,roleName}=identity;
 const groups:[string,[string,string,string?][]][]=[
  ['الرئيسية',[
   ['/secure-panel','لوحة المعلومات','dashboard.view'],
  ]],
  ['إدارة المحتوى',[
   ['/content','جميع المواد','content.view_all'],
   ['/audio','الصوتيات','content.manage.audio'],
   ['/video','المرئيات','content.manage.video'],
   ['/books','الكتب','content.manage.book'],
   ['/transcripts','التفريغات','content.manage.transcript'],
   ['/series','السلاسل العلمية','series.manage'],
   ['/clips','المقاطع','content.manage.clip'],
   ['/fatwas','الفتاوى المنشورة','content.manage.fatwa'],
   ['/media','مكتبة الوسائط','media.manage'],
   ['/categories','التصنيفات','taxonomy.manage'],
   ['/tags','الكلمات المفتاحية','taxonomy.manage'],
  ]],
  ['التعليم والطلاب',[
   ['/courses','الدورات التعليمية','courses.manage'],
   ['/assessments','الامتحانات والاختبارات','assessments.manage'],
   ['/grading','مركز تصحيح الإجابات','assessments.manage'],
   ['/users','إدارة الطلاب','users.view'],
   ['/member-settings','العضويات والتسجيل','users.view'],
   ['/rewards-settings','التحفيز والتحديات','users.view'],
   ['/reports','التقارير والتحليلات','users.view'],
  ]],
  ['التواصل والنشر',[
   ['/announcements','إعلانات ورسائل المنصة','announcements.manage'],
   ['/push-broadcast','إشعارات المتصفح','notifications.manage'],
   ['/fatwa-inbox','صندوق أسئلة الفتاوى','fatwa_inbox.manage'],
   ['/live-events','جدولة البث المباشر','live.manage'],
  ]],
  ['إدارة النظام',[
   ['/administrators','فريق الإدارة','admins.manage'],
   ['/roles','الأدوار والصلاحيات','roles.manage'],
   ['/audit-logs','سجل العمليات','audit.view'],
   ['/settings','إعدادات العرض','settings.manage'],
   ...(role==='OWNER'?[['/operations','التشغيل والصيانة'] as [string,string]]:[]),
  ]],
 ];
 const navigation=groups.map(([title,items])=>({title,items:items.filter(([, ,permission])=>!permission||can(identity,permission))})).filter(group=>group.items.length>0);
 return <div className="manage-shell"><aside className="manage-nav"><div className="manage-brand"><span className="manage-brand-mark" aria-hidden="true">أ</span><div><strong>تراث الشيخ إمام بن علي الأثري</strong><small>مركز إدارة المنصة</small></div></div><div className="manage-user"><span className="manage-user-avatar" aria-hidden="true">{(user.email??"م").slice(0,1).toUpperCase()}</span><div><strong>{roleName}</strong><small dir="ltr">{user.email}</small></div></div><AdminNavigation groups={navigation}/><div className="manage-nav-footer"><ThemeToggle/><form action={logout}><button>تسجيل الخروج</button></form></div></aside><main className="manage-main">{children}</main></div>;
}
