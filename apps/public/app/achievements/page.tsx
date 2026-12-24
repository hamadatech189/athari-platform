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
 const c=await supabase();
 const {data:{user},error:authError}=await c.auth.getUser();
 if(authError||!user)redirect('/login?next=%2Fachievements');
 const [{data:settings},{data:profile},{data:favorites,count:favCount},{data:reading},{data:listening}]=await Promise.all([
  c.from('site_settings').select('value').eq('key','rewards_settings').eq('is_public',true).maybeSingle(),
  c.from('profiles').select('display_name').eq('id',user.id).maybeSingle(),
  c.from('favorites').select('content_id,created_at',{count:'exact'}).eq('user_id',user.id).order('created_at',{ascending:false}).limit(500),
  c.from('reading_progress').select('content_id,updated_at').eq('user_id',user.id).order('updated_at',{ascending:false}).limit(500),
  c.from('media_progress').select('content_id,updated_at').eq('user_id',user.id).order('updated_at',{ascending:false}).limit(500)
 ]);
 const cfg=settings?.value&&typeof settings.value==='object'?settings.value as Record<string,unknown>:{};
 if(cfg.enabled===false)return <AuthFrame title="الإنجازات"><p>صفحة التحفيز متوقفة مؤقتًا من إدارة المنصة.</p><Link href="/account">العودة إلى حسابي</Link></AuthFrame>;
 const start=since();
 const weeklyReading=(reading??[]).filter(x=>x.updated_at>=start).length;
 const weeklyListening=(listening??[]).filter(x=>x.updated_at>=start).length;
 const weeklySaved=(favorites??[]).filter(x=>x.created_at>=start).length;
 const targets={
  reading:typeof cfg.weekly_reading==='number'?cfg.weekly_reading:3,
  listening:typeof cfg.weekly_listening==='number'?cfg.weekly_listening:3,
  saved:typeof cfg.weekly_library==='number'?cfg.weekly_library:2
 };
 const achievements=[
  {title:'بداية المكتبة',description:'احفظ أول مادة للعودة إليها.',earned:(favCount??0)>0,icon:'♡'},
  {title:'قارئ منتظم',description:'استكمل قراءة كتاب علمي.',earned:(reading??[]).length>0,icon:'▤'},
  {title:'متابع الدروس',description:'تابع درسًا صوتيًا أو مرئيًا.',earned:(listening??[]).length>0,icon:'▶'},
  {title:'مكتبة عامرة',description:'احفظ عشر مواد علمية.',earned:(favCount??0)>=10,icon:'✦'}
 ];
 const name=profile?.display_name||'طالب العلم';
 const showProgress=cfg.show_progress!==false;
 const message=typeof cfg.welcome_message==='string'?cfg.welcome_message:'المداومة على العلم والعمل به أعظم الإنجازات.';
 const goals=[
  {key:'reading',title:'متابعة القراءة',value:weeklyReading,target:targets.reading},
  {key:'listening',title:'متابعة الدروس',value:weeklyListening,target:targets.listening},
  {key:'saved',title:'حفظ مواد للمكتبة',value:weeklySaved,target:targets.saved}
 ];
 return <AuthFrame title="إنجازاتي العلمية">
 <section className="ath-achievements-page">
  <div className="ath-achievements-hero"><span>المطالعة والمتابعة</span><h2>مرحبًا يا {name}</h2><p>{message}</p><small>تعتمد هذه المؤشرات على نشاط القراءة والاستماع والمحفوظات، لا على نظام الدورات.</small></div>
  <h2>نشاط الأيام السبعة الأخيرة</h2>
  <div className="ath-challenge-grid">
   {goals.map(x=><article key={x.key}><strong>{x.title}</strong><p>{showProgress?`${x.value} من ${x.target}`:'تابع نشاطك العلمي'}</p>{showProgress&&<div className="ath-challenge-track"><span style={{width:`${pct(x.value,x.target)}%`}}/></div>}{showProgress&&<small>{pct(x.value,x.target)}% من الهدف</small>}</article>)}
  </div>
  <h2>شارات المتابعة</h2>
  <div className="ath-achievement-grid">{achievements.map(a=><article key={a.title} className={a.earned?'is-earned':''}><span aria-hidden="true">{a.icon}</span><div><strong>{a.title}</strong><p>{a.description}</p></div><b>{a.earned?'مكتسب':'لم يكتمل بعد'}</b></article>)}</div>
  <p className="ath-achievements-note">البيانات من سجلات المكتبة الفعلية. لا تُمنح مكافآت مالية ولا تُعرض إنجازات افتراضية.</p>
  <Link href="/account">العودة إلى حسابي</Link>
 </section></AuthFrame>;
}
