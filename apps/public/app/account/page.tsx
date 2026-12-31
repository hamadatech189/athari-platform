import {noIndex} from '../../lib/seo';
export const metadata=noIndex;
import {redirect} from 'next/navigation';
import Link from 'next/link';
import Image from 'next/image';
import {supabase} from '../../lib/supabase';
import {AuthFrame} from '../auth-frame';
import {logout,saveProfile,acceptPrivacy,updateAvatar} from '../auth-actions';
import {GeoFields} from '../register/geo-fields';
import {ISLAMIC_COUNTRIES} from '../../lib/islamic-countries';
import {profileComplete,needsPrivacy,isSuspended} from '../../lib/member-profile';
import {href} from '../../lib/archive';
import {CourseDashboard} from './course-dashboard';
async function loadAccountContext(){const c=await supabase();const {data,error}=await c.auth.getUser();return {c,data,error,maxBirthDate:new Date(Date.now()-86400000).toISOString().slice(0,10)};}
export default async function Page({searchParams}:{searchParams:Promise<Record<string,string|undefined>>}){
 const q=await searchParams;const {c,data,error,maxBirthDate}=await loadAccountContext();if(error||!data.user)redirect('/login');
 const userId=data.user.id;
 const [{data:profile,error:profileError},favorites,reading,media,fatwaRequests]=await Promise.all([
  c.from('profiles').select('display_name,first_name,middle_name,last_name,phone,country_code,country_name,administrative_area,locality,birth_date,gender,privacy_required,privacy_accepted_at,avatar_path,account_suspended').eq('id',userId).single(),
  c.from('favorites').select('content_id',{count:'exact',head:true}).eq('user_id',userId),
  c.from('reading_progress').select('content_id,page_number,updated_at').eq('user_id',userId).order('updated_at',{ascending:false}).limit(5),
  c.from('media_progress').select('content_id,position_seconds,duration_seconds,updated_at').eq('user_id',userId).order('updated_at',{ascending:false}).limit(5),
  c.from('fatwa_submissions').select('id,topic,question,answer,status,created_at,published_content_id').eq('user_id',userId).order('created_at',{ascending:false}).limit(10)
 ]);
 if(isSuspended(profile))redirect('/login?blocked=1');
 const name=profile?.display_name||'';
 const picture=profile?.avatar_path?(await c.storage.from('athari-avatars').createSignedUrl(profile.avatar_path,600)).data?.signedUrl:undefined;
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
 const favoriteCount=favorites.count??0;
 const score=favoriteCount+(readingItems.length*2)+(mediaItems.length*2);
 const studentLevel=score>=20?'باحث نشيط':score>=8?'متابع مجتهد':score>=1?'بداية طيبة':'أهلًا بطالب العلم';
 const achievements=[
  {title:'أول مادة محفوظة',description:'بدأت بناء مكتبتك العلمية.',earned:favoriteCount>0,icon:'♡'},
  {title:'قارئ نشط',description:'حفظت موضع قراءة للعودة إليه.',earned:readingItems.length>0,icon:'▤'},
  {title:'متابع للدروس',description:'بدأت متابعة درس صوتي أو مرئي.',earned:mediaItems.length>0,icon:'▶'},
  {title:'مكتبة عامرة',description:'حفظت عشر مواد علمية.',earned:favoriteCount>=10,icon:'✦'}
 ];
 return <AuthFrame variant="account" title={name?`مرحبًا، ${name}`:'حسابي'}>
  {needsPrivacy(profile)&&<section className="notice"><h2>سياسة الخصوصية</h2><p>قبل استخدام الخدمات الشخصية، يرجى قراءة سياسة الخصوصية والموافقة عليها.</p><form className="auth-form" action={acceptPrivacy}><label><input type="checkbox" name="consent" required/> أوافق على <Link href="/privacy">سياسة الخصوصية</Link>.</label><button type="submit">تأكيد الموافقة</button></form></section>}
  <section className="ath-student-dashboard" aria-labelledby="ath-student-dashboard-title">
   <div className="ath-student-welcome"><div><span className="ath-student-eyebrow">مساحتك التعليمية</span><h2 id="ath-student-dashboard-title">مكتبتك ومتابعتك العلمية</h2><p>تابع تقدمك، وواصل من حيث توقفت، واجمع موادك في مكتبة واحدة.</p></div><div className="ath-student-level"><span className="ath-student-mark" aria-hidden="true">✦</span><strong>{studentLevel}</strong><small>{score} نقاط متابعة</small></div></div>
   <div className="ath-student-stats">
    <Link href="/library" className="ath-student-stat"><span>♡</span><strong>{favoriteCount}</strong><small>مادة محفوظة</small></Link>
    <Link href="/books" className="ath-student-stat"><span>▤</span><strong>{readingItems.length}</strong><small>كتاب تتابعه</small></Link>
    <Link href="/audio" className="ath-student-stat"><span>▶</span><strong>{mediaItems.length}</strong><small>درس تتابعه</small></Link>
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
   <div className="ath-student-shortcuts"><Link href="/account/courses">دوراتي العلمية</Link><Link href="/account/assessments">اختباراتي</Link><Link href="/account/certificates">شهاداتي</Link><Link href="/books">الكتب</Link><Link href="/audio">الدروس الصوتية</Link><Link href="/video">الدروس المرئية</Link><Link href="/notifications">الإشعارات</Link><Link href="/library">المكتبة الشخصية</Link><Link href="/achievements">إنجازاتي العلمية</Link></div>
  </section>
  <CourseDashboard compact/>
  <section className="ath-student-panel">
   <div className="ath-student-panel-heading"><h3>أسئلتي الشرعية وردودها</h3><Link href="/ask-fatwa">إرسال سؤال جديد</Link></div>
   {fatwaRequests.error?<p role="alert" className="auth-error">تعذر تحميل الأسئلة الشرعية الخاصة بك.</p>:(fatwaRequests.data??[]).length?
    (fatwaRequests.data??[]).map(item=><article className="ath-student-reading" key={item.id}>
     <strong>{item.topic}</strong>
     <p>{item.question}</p>
     <small>الحالة: {item.status==='answered'?'تم الرد عليك':item.status==='published'?'نُشرت الفتوى':item.status==='in_review'?'قيد المراجعة':item.status==='needs_info'?'مطلوب معلومات إضافية':item.status==='closed'||item.status==='rejected'?'أُغلِق السؤال':'قيد الانتظار'} · {new Date(item.created_at).toLocaleDateString('ar-EG')}</small>
     {item.answer&&(item.status==='answered'||item.status==='published'||item.status==='needs_info')&&<div className="m-card"><strong>الإجابة:</strong><p style={{whiteSpace:'pre-wrap'}}>{item.answer}</p>{item.status==='published'&&<Link href="/fatwas">تصفح الأرشيف المنشور</Link>}</div>}
    </article>):<p>لم تُرسل أسئلة من هذا الحساب حتى الآن. تُعرض الردود الخاصة هنا ولا يراها المستخدمون الآخرون.</p>}
  </section>
  {profileError?<p role="alert">تعذر تحميل بيانات الحساب. قد تحتاج إلى تطبيق تحديث قاعدة البيانات P2.</p>:<>
 {(q.complete||!profileComplete(profile))&&<p className="auth-error" role="status">أكمل بياناتك الشخصية المطلوبة لإتمام التسجيل قبل استخدام خدمات الحساب.</p>}
 {q.error&&<p className="auth-error" role="alert">تعذر حفظ البيانات. تأكد من صحة جميع الحقول والدولة المختارة.</p>}{q.saved&&<p role="status">تم حفظ بياناتك بنجاح.</p>}
 <section className="ath-student-panel"><h2>الصورة الشخصية</h2>{picture&&<Image src={picture} alt="صورتك الشخصية" width={96} height={96} unoptimized style={{borderRadius:'50%',objectFit:'cover'}}/>}
 {q.avatar_error&&<p className="auth-error" role="alert">تعذر رفع الصورة. اختر JPG أو PNG أو WebP بحجم لا يتجاوز 2 ميجابايت.</p>}
 <form className="auth-form" action={updateAvatar}><label>تغيير الصورة<input name="avatar" type="file" accept="image/jpeg,image/png,image/webp" required/></label><button>حفظ الصورة</button></form>
 <p><Link href="/forgot-password">تغيير كلمة المرور أو استعادتها</Link> · <Link href="/notifications">إعدادات الإشعارات</Link></p></section>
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
