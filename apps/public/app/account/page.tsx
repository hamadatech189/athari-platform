import {noIndex} from '../../lib/seo';
export const metadata=noIndex;
import {redirect} from 'next/navigation';
import Link from 'next/link';
import {supabase} from '../../lib/supabase';
import {AuthFrame} from '../auth-frame';
import {logout,saveProfile} from '../auth-actions';
import {GeoFields} from '../register/geo-fields';
import {ISLAMIC_COUNTRIES} from '../../lib/islamic-countries';
import {profileComplete} from '../../lib/member-profile';
import {href} from '../../lib/archive';
async function loadAccountContext(){const c=await supabase();const {data,error}=await c.auth.getUser();return {c,data,error,maxBirthDate:new Date(Date.now()-86400000).toISOString().slice(0,10)};}
export default async function Page({searchParams}:{searchParams:Promise<Record<string,string|undefined>>}){
 const q=await searchParams;const {c,data,error,maxBirthDate}=await loadAccountContext();if(error||!data.user)redirect('/login');
 const userId=data.user.id;
 const [{data:profile,error:profileError},favorites,reading,media,lessons,enrollments,attempts,certificates]=await Promise.all([
  c.from('profiles').select('display_name,first_name,middle_name,last_name,phone,country_code,country_name,administrative_area,locality,birth_date,gender').eq('id',userId).single(),
  c.from('favorites').select('content_id',{count:'exact',head:true}).eq('user_id',userId),
  c.from('reading_progress').select('content_id,page_number,updated_at').eq('user_id',userId).order('updated_at',{ascending:false}).limit(5),
  c.from('media_progress').select('content_id,position_seconds,duration_seconds,updated_at').eq('user_id',userId).order('updated_at',{ascending:false}).limit(5),
  c.from('course_lesson_progress').select('lesson_id',{count:'exact',head:true}).eq('user_id',userId).eq('completed',true),
  c.from('course_enrollments').select('course_id,status,enrolled_at').eq('user_id',userId).in('status',['active','completed']).order('enrolled_at',{ascending:false}).limit(5),
  c.from('assessment_attempts').select('id,status,score,max_score,passed,started_at').eq('user_id',userId).order('started_at',{ascending:false}).limit(5),
  c.from('course_certificates').select('id,course_title,issued_at').eq('user_id',userId).order('issued_at',{ascending:false}).limit(20)
 ]);
 const name=profile?.display_name||'';
 type StudentContent={id:string;kind:string;title:string;slug:string;summary:string|null;published_at:string|null};
 const mediaIds=(media.data??[]).map(x=>x.content_id);
 const readingIds=(reading.data??[]).map(x=>x.content_id);
 const [mediaContent,readingContent]=await Promise.all([
  mediaIds.length?c.from('content_items').select('id,kind,title,slug,summary,published_at').in('id',mediaIds).eq('status','Published').is('deleted_at',null):Promise.resolve({data:[] as StudentContent[]}),
  readingIds.length?c.from('content_items').select('id,kind,title,slug,summary,published_at').in('id',readingIds).eq('status','Published').is('deleted_at',null):Promise.resolve({data:[] as StudentContent[]})
 ]);
 const mediaRows=(mediaContent.data??[]) as StudentContent[];
 const readingRows=(readingContent.data??[]) as StudentContent[];
 const mediaItems=(media.data??[]).flatMap(progress=>{const item=mediaRows.find(x=>x.id===progress.content_id);return item?[{...item,...progress}]:[];});
 const readingItems=(reading.data??[]).flatMap(progress=>{const item=readingRows.find(x=>x.id===progress.content_id);return item?[{...item,...progress}]:[];});
 const completedLessons=lessons.count??0;
 const favoriteCount=favorites.count??0;
 const enrolledCount=(enrollments.data??[]).length;
 const passedAttempts=(attempts.data??[]).filter(x=>x.passed===true).length;
 const certificateCount=(certificates.data??[]).length;
 const levelScore=completedLessons+passedAttempts*2+certificateCount*5;
 const studentLevel=levelScore>=30?'طالب متميز':levelScore>=15?'طالب مجتهد':levelScore>=5?'طالب نشيط':'بداية مباركة';
 const achievements=[
  {title:'أول مادة محفوظة',description:'بدأت بناء مكتبتك الخاصة.',earned:favoriteCount>0,icon:'♡'},
  {title:'خطوة في التعلم',description:'أكملت درسًا من إحدى الدورات.',earned:completedLessons>0,icon:'✓'},
  {title:'قارئ نشط',description:'حفظت موضع قراءة للعودة إليه.',earned:readingItems.length>0,icon:'▤'},
  {title:'متابع للدروس',description:'بدأت متابعة مادة صوتية أو مرئية.',earned:mediaItems.length>0,icon:'▶'},
  {title:'مجتاز الاختبارات',description:'اجتزت اختبارًا واحدًا على الأقل.',earned:passedAttempts>0,icon:'✎'},
  {title:'صاحب شهادة',description:'حصلت على شهادة إتمام دورة.',earned:certificateCount>0,icon:'♜'},
 ];
 return <AuthFrame title={name?`مرحبًا، ${name}`:'حسابي'}>
  <section className="ath-student-dashboard" aria-labelledby="ath-student-dashboard-title">
   <div className="ath-student-welcome"><div><span className="ath-student-eyebrow">مساحتك التعليمية</span><h2 id="ath-student-dashboard-title">رحلتك في طلب العلم</h2><p>تابع تقدمك، وواصل من حيث توقفت، واجمع موادك في مكتبة واحدة.</p></div><div className="ath-student-level"><span className="ath-student-mark" aria-hidden="true">✦</span><strong>{studentLevel}</strong><small>{levelScore} رصيد إنجاز مبدئي</small></div></div>
   <div className="ath-student-stats">
    <Link href="/library" className="ath-student-stat"><span>♡</span><strong>{favoriteCount}</strong><small>مادة محفوظة</small></Link>
    <Link href="/courses" className="ath-student-stat"><span>▤</span><strong>{enrolledCount}</strong><small>دورة تتابعها</small></Link>
    <Link href="/certificates" className="ath-student-stat"><span>♜</span><strong>{certificateCount}</strong><small>شهادة إتمام</small></Link>
    <Link href="/courses" className="ath-student-stat"><span>✓</span><strong>{completedLessons}</strong><small>درس مكتمل</small></Link>
    <Link href="/assessments" className="ath-student-stat"><span>✎</span><strong>{passedAttempts}</strong><small>اختبار مجتاز</small></Link>
   </div>
   <div className="ath-student-dashboard-grid">
    <section className="ath-student-panel"><div className="ath-student-panel-heading"><h3>واصل التعلم</h3><Link href="/library">عرض مكتبتي</Link></div>
     {mediaItems.length?mediaItems.slice(0,3).map(item=><article className="ath-student-resume" key={item.id}><div><Link href={href(item)}>{item.title}</Link><small>آخر متابعة: {new Date(item.updated_at).toLocaleDateString('ar-EG')}</small></div><Link className="ath-student-resume-link" href={href(item)}>استكمال</Link></article>):<p className="ath-student-empty">ستظهر هنا المواد الصوتية والمرئية التي بدأت متابعتها.</p>}
     {readingItems.length>0&&<div className="ath-student-reading"><strong>استكمال القراءة</strong>{readingItems.slice(0,2).map(item=><article key={item.id}><Link href={href(item)}>{item.title}</Link><small>آخر موضع: الصفحة {item.page_number}</small></article>)}</div>}
    </section>
    <section className="ath-student-panel"><div className="ath-student-panel-heading"><h3>إنجازاتك</h3><span>{achievements.filter(x=>x.earned).length} / {achievements.length}</span></div>
     <div className="ath-student-achievements">{achievements.map(item=><div className={`ath-student-achievement ${item.earned?'is-earned':''}`} key={item.title}><span aria-hidden="true">{item.icon}</span><div><strong>{item.title}</strong><small>{item.description}</small></div><b>{item.earned?'تم':'قريبًا'}</b></div>)}</div>
    </section>
   </div>
   <div className="ath-student-shortcuts"><Link href="/courses">الدورات التعليمية</Link><Link href="/assessments">الاختبارات</Link><Link href="/certificates">شهاداتي</Link><Link href="/notifications">الإشعارات</Link><Link href="/library">المكتبة الشخصية</Link><Link href="/achievements">إنجازاتي وتحدياتي</Link></div>
  </section>
  {profileError?<p role="alert">تعذر تحميل بيانات الحساب. قد تحتاج إلى تطبيق تحديث قاعدة البيانات P2.</p>:<>
 {(q.complete||!profileComplete(profile))&&<p className="auth-error" role="status">أكمل بياناتك الشخصية المطلوبة لإتمام التسجيل قبل استخدام خدمات الحساب.</p>}
 {q.error&&<p className="auth-error" role="alert">تعذر حفظ البيانات. تأكد من صحة جميع الحقول والدولة المختارة.</p>}{q.saved&&<p role="status">تم حفظ بياناتك بنجاح.</p>}
 <form className="auth-form" action={saveProfile}>
 <h2>بياناتي الشخصية</h2>
 <label>الاسم الأول<input name="first_name" defaultValue={profile?.first_name||''} required minLength={2}/></label>
 <label>الاسم الأوسط<input name="middle_name" defaultValue={profile?.middle_name||''} required minLength={2}/></label>
 <label>اسم العائلة<input name="last_name" defaultValue={profile?.last_name||''} required minLength={2}/></label>
 <label>رقم الهاتف<input name="phone" type="tel" dir="ltr" defaultValue={profile?.phone||''} required pattern="[+]?[0-9]{7,15}"/></label>
 <GeoFields
  countries={ISLAMIC_COUNTRIES.map(([code,countryName])=>({code,name:countryName}))}
  initialCountry={profile?.country_code||''}
  initialAreaName={profile?.administrative_area||''}
  initialLocality={profile?.locality||''}
 />
 <label>تاريخ الميلاد<input name="birth_date" type="date" defaultValue={profile?.birth_date||''} required max={maxBirthDate}/></label>
 <fieldset className="gender-field"><legend>النوع</legend><label><input type="radio" name="gender" value="male" defaultChecked={profile?.gender==='male'} required/> ذكر</label><label><input type="radio" name="gender" value="female" defaultChecked={profile?.gender==='female'} required/> أنثى</label></fieldset>
 <label>البريد الإلكتروني<input value={data.user.email||''} readOnly type="email"/></label>
 <button type="submit">حفظ البيانات</button>
 </form></>}
 <div className="auth-links"><Link href="/notifications">إشعاراتي</Link><Link href="/library">مكتبتي الشخصية</Link><Link href="/">العودة للموقع</Link></div>
 <form className="auth-form" action={logout}><button>تسجيل الخروج</button></form>
 </AuthFrame>;
}
