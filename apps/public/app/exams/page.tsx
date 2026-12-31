import Image from 'next/image';
import Link from 'next/link';
import {ClipboardCheck,Clock,CalendarDays,ArrowUpLeft} from 'lucide-react';
import {Frame} from '../archive-ui';
import {ArchiveMasthead} from '../archive-masthead';
import {archive} from '../../lib/archive';
import {publicMetadata} from '../../lib/seo';
import {cairoDisplay} from '@athari/shared/cairo-time';
export const metadata=publicMetadata('/exams','الاختبارات العلمية');
type Exam={id:string;title:string;description:string;course_title:string|null;starts_at:string|null;ends_at:string|null;duration_minutes:number;max_attempts:number;question_count:number;total_points:number;available:boolean;has_cover?:boolean};
export default async function Page({searchParams}:{searchParams:Promise<{q?:string;page?:string}>}){
 const q=await searchParams,c=await archive(),page=Math.max(1,Math.min(1000,Number.parseInt(q.page??'1',10)||1)),search=String(q.q??'').slice(0,150);
 const [{data:{user}},r]=await Promise.all([c.auth.getUser(),c.rpc('public_exam_catalog',{p_query:search,p_offset:(page-1)*24})]);if(r.error)throw new Error('تعذر قراءة الاختبارات');
 const rows=(r.data??[]) as Exam[];const link=(n:number)=>'/exams?'+new URLSearchParams({q:search,page:String(n)});
 return <Frame><ArchiveMasthead title="الاختبارات العلمية" kind="course" description="اختبارات مستقلة واختبارات الدورات. اطلع على الوقت والتعليمات، وسجّل الدخول لمتابعة محاولاتك ونتائجك."/>
 <form action="/exams" className="archive-filter"><label>البحث عن اختبار<input name="q" type="search" defaultValue={search} maxLength={150}/></label><button className="archive-button">بحث</button></form>
 <p><Link className="archive-button" href={user?'/account/assessments':'/login?next=%2Faccount%2Fassessments'}>اختباراتي ونتائجي <ArrowUpLeft size={16} aria-hidden="true"/></Link></p>
 <div className="education-catalog-grid">{rows.slice(0,24).map(x=><article key={x.id} className="panel education-catalog-card">{x.has_cover?<Image src={'/api/exams/image?assessment='+x.id} width={640} height={320} unoptimized alt="غلاف الاختبار" className="education-exam-cover"/>:<div className="education-card-icon"><ClipboardCheck size={32} strokeWidth={1.5}/></div>}<span className="eyebrow">{x.course_title??'اختبار مستقل'}</span><h2>{x.title}</h2><p>{x.description}</p><div className="education-card-meta"><span><Clock size={15}/> {x.duration_minutes} دقيقة</span><span>{x.question_count} سؤال · {x.total_points} درجة</span></div><p><CalendarDays size={15}/> {x.starts_at?cairoDisplay(x.starts_at):'متاح حسب الإعدادات'}{x.ends_at&&' — '+cairoDisplay(x.ends_at)}</p><Link className="archive-button" href={user?'/account/assessments?exam='+x.id:'/login?next='+encodeURIComponent('/account/assessments?exam='+x.id)}>{x.available?'عرض التعليمات والبدء':'التفاصيل وحالة الإتاحة'}</Link></article>)}</div>
 {!rows.length&&<p className="royal-empty">لا توجد اختبارات مطابقة الآن.</p>}
 <nav className="archive-pages" aria-label="صفحات الاختبارات">{page>1&&<Link href={link(page-1)}>السابق</Link>}<span>صفحة {page}</span>{rows.length>24&&<Link href={link(page+1)}>التالي</Link>}</nav></Frame>;
}
