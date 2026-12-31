import type {ReactNode} from 'react';
import {requireAdmin,can} from '../../lib/access';
import {logout} from '../auth-actions';
import {ThemeToggle} from '@athari/shared/theme-toggle';
import {AdminShell} from './admin-shell';
import {AdminAlertBell} from './admin-alert-bell';
import './manage.css';
import './heritage-admin.css';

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
   ['/benefits','الفوائد المكتوبة','content.manage.article'],
   ['/fatwas','الفتاوى المنشورة','content.manage.fatwa'],
   ['/media','مكتبة الوسائط','media.manage'],
   ['/categories','التصنيفات','taxonomy.manage'],
   ['/tags','الكلمات المفتاحية','taxonomy.manage'],
  ]],
  ['التعليم',[
   ['/courses','الدورات العلمية','courses.manage'],
   ['/course-enrollments','طلبات الالتحاق','courses.enrollments'],
   ['/course-students','إدارة ومتابعة الطلاب','courses.students'],
   ['/education-reports','التقارير التعليمية','courses.reports'],
   ['/assessments','الاختبارات والتصحيح','assessments.manage'],
   ['/certificates','الشهادات','certificates.manage'],
  ]],
  ['المستخدمون والتقارير',[
   ['/users','إدارة المستخدمين','users.view'],
   ['/member-settings','العضويات والتسجيل','users.view'],
   ['/rewards-settings','التحفيز والتحديات','users.view'],
   ['/reports','التقارير والتحليلات','users.view'],
  ]],
  ['التواصل والنشر',[
   ['/admin-notifications','إشعارات الإدارة'],
   ['/announcements','الشريط الإعلاني والإعلانات','announcements.manage'],
   ['/push-broadcast','إشعارات المتصفح','notifications.manage'],
   ['/fatwa-inbox','صندوق أسئلة الفتاوى','fatwa_inbox.manage'],
   ['/community','التعليقات والبلاغات','community.manage'],
   ['/live-events','جدولة البث المباشر','live.manage'],
  ]],
  ['إدارة النظام',[
   ['/administrators','إدارة المشرفين والصلاحيات','admins.manage'],
   ['/roles','الأدوار والصلاحيات','roles.manage'],
   ['/audit-logs','سجل العمليات','audit.view'],
   ['/settings','إعدادات العرض','settings.manage'],
   ...(role==='OWNER'?[['/operations','الهوية والمظهر والصيانة'] as [string,string],['/education-settings','إعدادات التعليم'] as [string,string]]:[]),
  ]],
 ];
 const navigation=groups.map(([title,items])=>({title,items:items.filter(([, ,permission])=>!permission||can(identity,permission))})).filter(group=>group.items.length>0);
 return <AdminShell navigation={navigation}
  brand={<div className="manage-brand"><span className="manage-brand-mark" aria-hidden="true">۞</span><div><strong>تُرَاثُ الشَّيْخِ إِمَامِ بْنِ عَلِيٍّ الأَثَرِيِّ</strong><small>مركز إدارة المنصة</small></div></div>}
  account={<div className="manage-user"><span className="manage-user-avatar" aria-hidden="true">{(user.email??"م").slice(0,1).toUpperCase()}</span><div><strong>{roleName}</strong><small dir="ltr">{user.email}</small></div></div>}
  theme={<ThemeToggle/>}
  notifications={<AdminAlertBell identity={identity}/>}
  logout={<form action={logout}><button type="submit">تسجيل الخروج</button></form>}
 >{children}</AdminShell>;
}
