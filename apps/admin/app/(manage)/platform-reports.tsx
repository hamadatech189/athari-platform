import Link from 'next/link';
import {requirePermission} from '../../lib/access';

type Summary={
 members:number;books:number;audio:number;video:number;fatwas:number;
 transcripts:number;series:number;pending_fatwas:number;pending_comments:number;
 open_reports:number;content_views:number;active_announcements:number
};
const stats:{key:keyof Summary;label:string;href:string}[]=[
 {key:'members',label:'المستخدمون المسجلون',href:'/users'},
 {key:'books',label:'الكتب المنشورة',href:'/books'},
 {key:'audio',label:'الدروس الصوتية',href:'/audio'},
 {key:'video',label:'الدروس المرئية',href:'/video'},
 {key:'fatwas',label:'الفتاوى المنشورة',href:'/fatwas'},
 {key:'transcripts',label:'التفريغات العلمية',href:'/transcripts'},
 {key:'series',label:'السلاسل العلمية',href:'/series'},
 {key:'pending_fatwas',label:'الأسئلة الشرعية قيد المراجعة',href:'/fatwa-inbox'},
 {key:'pending_comments',label:'التعليقات قيد المراجعة',href:'/community'},
 {key:'open_reports',label:'البلاغات المفتوحة',href:'/community'},
 {key:'content_views',label:'سجلات مشاهدة المحتوى',href:'/reports'},
 {key:'active_announcements',label:'الإعلانات النشطة',href:'/announcements'}
];

export async function PlatformReports(){
 const {c}=await requirePermission('users.view');
 const {data,error}=await c.rpc('admin_platform_summary');
 const summary=error||!data?null:data as Summary;
 return <div>
  <h1>التقارير والإحصائيات</h1>
  <p className="m-muted">مؤشرات حقيقية من قاعدة البيانات، دون بيانات افتراضية أو اعتماد على نظام الدورات.</p>
  {!summary?<p role="alert" className="m-error">تعذر تحميل التقارير. تحقق من صلاحية العرض وتحديث قاعدة البيانات.</p>:<>
   <section className="m-grid" aria-label="مؤشرات المنصة">
    {stats.map(x=><Link key={x.key} href={x.href} className="m-card">
     <small className="m-muted">{x.label}</small>
     <h2>{Number(summary[x.key]??0).toLocaleString('ar-EG')}</h2>
    </Link>)}
   </section>
   <section className="m-card">
    <h2>تصدير البيانات</h2>
    <p className="m-muted">يمكنك تنزيل تقارير المستخدمين والمواد العلمية المسموح لك بعرضها. التصدير محدود بعدد السجلات المذكور في التقرير.</p>
    <div className="m-actions"><Link href="/reports/export?type=students">تحميل تقرير المستخدمين CSV</Link><Link href="/reports/export?type=content">تحميل تقرير المحتوى CSV</Link></div>
   </section>
  </>}
 </div>;
}
