import {noIndex} from '../../lib/seo';
export const metadata=noIndex;
import Link from 'next/link';
import {redirect} from 'next/navigation';
import {supabase} from '../../lib/supabase';
import {AuthFrame} from '../auth-frame';
export const dynamic='force-dynamic';
const since=()=>{const d=new Date();d.setDate(d.getDate()-6);d.setHours(0,0,0,0);return d.toISOString();};
const pct=(n:number,target:number)=>Math.min(100,Math.round(n/Math.max(1,target)*100));
export default async function Page(){
 const c=await supabase();const {data:{user},error:authError}=await c.auth.getUser();
 if(authError||!user)redirect('/login?next=%2Fachievements');
 const [{data:settings},{data:profile},{data:lessons,count:lessonCount},{data:passed},{data:favorites,count:favCount},{count:certCount}]=await Promise.all([
  c.from('site_settings').select('value').eq('key','rewards_settings').eq('is_public',true).maybeSingle(),
  c.from('profiles').select('display_name').eq('id',user.id).maybeSingle(),
  c.from('course_lesson_progress').select('lesson_id,updated_at',{count:'exact'}).eq('user_id',user.id).eq('completed',true),
  c.from('assessment_attempts').select('id,started_at').eq('user_id',user.id).eq('status','graded').eq('passed',true),
  c.from('favorites').select('content_id,created_at',{count:'exact'}).eq('user_id',user.id),
  c.from('course_certificates').select('id',{count:'exact'}).eq('user_id',user.id)
 ]);
 const cfg=settings?.value&&typeof settings.value==='object'?settings.value as Record<string,unknown>:{};
 if(cfg.enabled===false)return <AuthFrame title="الإنجازات"><p>صفحة التحفيز متوقفة مؤقتًا من إدارة المنصة.</p><Link href="/account">العودة إلى حسابي</Link></AuthFrame>;
 const start=since();const weeklyLessons=(lessons??[]).filter(x=>x.updated_at>=start).length;
 const weeklyTests=(passed??[]).filter(x=>x.started_at>=start).length;
 const weeklySaved=(favorites??[]).filter(x=>x.created_at>=start).length;
 const targets={lessons:typeof cfg.weekly_lessons==='number'?cfg.weekly_lessons:3,tests:typeof cfg.weekly_assessments==='number'?cfg.weekly_assessments:2,saved:typeof cfg.weekly_library==='number'?cfg.weekly_library:2};
 const achievements=[
  {title:'بداية المكتبة',description:'احفظ أول مادة للعودة إليها.',earned:(favCount??0)>0,icon:'♡'},
  {title:'خطوة تعليمية',description:'أكمل أول درس في دورة.',earned:(lessonCount??0)>0,icon:'✓'},
  {title:'مثابر في الاختبارات',description:'اجتز أول اختبار.',earned:(passed??[]).length>0,icon:'✎'},
  {title:'صاحب شهادة',description:'احصل على شهادة إتمام.',earned:(certCount??0)>0,icon:'♜'},
  {title:'مكتبة عامرة',description:'احفظ عشر مواد علمية.',earned:(favCount??0)>=10,icon:'▤'},
  {title:'متعلم نشيط',description:'أكمل عشرة دروس.',earned:(lessonCount??0)>=10,icon:'✦'}
 ];
 const name=profile?.display_name||'طالب العلم';
 const showProgress=cfg.show_progress!==false;
 const message=typeof cfg.welcome_message==='string'?cfg.welcome_message:'خطوات صغيرة مستمرة تصنع أثرًا كبيرًا.';
 return <AuthFrame title="إنجازاتي وتحدياتي">
 <section className="ath-achievements-page">
  <div className="ath-achievements-hero"><span>رحلتك التعليمية</span><h2>أحسنت يا {name}</h2><p>{message}</p><small>هذه الصفحة تعرض إنجازاتك الفعلية دون ترتيب تنافسي أو ضغط.</small></div>
  <h2>تحديات الأيام السبعة الأخيرة</h2>
  <div className="ath-challenge-grid">
   {([{key:'lessons',title:'إكمال الدروس',value:weeklyLessons,target:targets.lessons},{key:'tests',title:'اجتياز الاختبارات',value:weeklyTests,target:targets.tests},{key:'saved',title:'حفظ مواد للمكتبة',value:weeklySaved,target:targets.saved}] as const).map(x=><article key={x.key}><strong>{x.title}</strong><p>{showProgress?`${x.value} من ${x.target}`:'تابع نشاطك التعليمي'}</p>{showProgress&&<div className="ath-challenge-track"><span style={{width:`${pct(x.value,x.target)}%`}}/></div>}{showProgress&&<small>{pct(x.value,x.target)}% من الهدف</small>}</article>)}
  </div>
  <h2>شارات الإنجاز</h2>
  <div className="ath-achievement-grid">{achievements.map(a=><article key={a.title} className={a.earned?'is-earned':''}><span aria-hidden="true">{a.icon}</span><div><strong>{a.title}</strong><p>{a.description}</p></div><b>{a.earned?'مكتسب':'لم يكتمل بعد'}</b></article>)}</div>
  <p className="ath-achievements-note">الأهداف أسبوعية استرشادية، وتُحسب من سجلات الدروس والاختبارات والمكتبة الموجودة. لا تُمنح نقاط أو مكافآت تلقائية في هذه المرحلة.</p>
  <Link href="/account">العودة إلى حسابي</Link>
 </section></AuthFrame>;
}
