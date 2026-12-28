import {noIndex} from '../../lib/seo';
export const metadata=noIndex;
import Link from 'next/link';
import {redirect} from 'next/navigation';
import {supabase} from '../../lib/supabase';
import {AuthFrame} from '../auth-frame';
import {PushControl} from './push-control';
import {markAllNotificationsRead,markNotificationRead,saveNotificationPreferences} from './actions';
export const dynamic='force-dynamic';

type Preferences={new_books:boolean;new_transcripts:boolean;new_audio:boolean;new_video:boolean;new_fatwas:boolean;new_clips:boolean;new_series:boolean;live_stream:boolean;course_updates:boolean;assessment_reminders:boolean;important_email:boolean};
type Notification={id:string;notification_type:string;title:string;body:string;href:string;created_at:string;read_at:string|null};
const preferenceLabels:[keyof Preferences,string][]=[
 ['new_books','كتب جديدة'],['new_transcripts','تفريغات جديدة'],['new_audio','دروس صوتية جديدة'],
 ['new_video','دروس مرئية جديدة'],['new_fatwas','فتاوى جديدة'],['new_clips','مقاطع دعوية جديدة'],
 ['new_series','سلاسل علمية جديدة'],['live_stream','بدء البث المباشر'],['course_updates','نشر دروس جديدة في دوراتي'],['assessment_reminders','فتح الاختبارات وتذكير المواعيد'],['important_email','إشعارات البريد الإلكتروني المهمة (عند تفعيلها من الإدارة)']
];
export default async function Page({searchParams}:{searchParams:Promise<Record<string,string|undefined>>}){
 const query=await searchParams;const client=await supabase();const {data:{user},error:userError}=await client.auth.getUser();if(userError||!user)redirect('/login');
 const [prefResult,notificationResult]=await Promise.all([
  client.from('notification_preferences').select('new_books,new_transcripts,new_audio,new_video,new_fatwas,new_clips,new_series,live_stream,course_updates,assessment_reminders,important_email').eq('user_id',user.id).maybeSingle(),
  client.from('user_notifications').select('id,notification_type,title,body,href,created_at,read_at').eq('user_id',user.id).order('created_at',{ascending:false}).limit(100)
 ]);
 const preferences=(prefResult.data??{}) as Partial<Preferences>;const notifications=(notificationResult.data??[]) as Notification[];const unread=notifications.filter(n=>!n.read_at).length;
 return <AuthFrame title="إشعاراتي">
  <p>تصل قرارات الالتحاق والنتائج والشهادات داخل المنصة؛ يمكنك التحكم في تحديثات الدروس والتذكيرات الاختيارية.</p>
  {query.saved&&<p role="status">تم حفظ تفضيلات الإشعارات.</p>}{query.error&&<p className="auth-error" role="alert">تعذر تنفيذ الطلب. حاول مرة أخرى.</p>}
  {prefResult.error||notificationResult.error?<p className="auth-error" role="alert">تعذر تحميل الإشعارات. قد تحتاج المنصة إلى تحديث قاعدة البيانات.</p>:<>
   <PushControl publicKey={process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY??''}/><section className="auth-form"><h2>اختيار ما تريد متابعته</h2><form action={saveNotificationPreferences} className="auth-form">{preferenceLabels.map(([key,label])=><label key={key} style={{display:'flex',alignItems:'center',gap:10}}><input type="checkbox" name={key} defaultChecked={preferences[key]===true} style={{width:18,height:18}}/> {label}</label>)}<button type="submit">حفظ التفضيلات</button></form></section>
   <section className="auth-form"><div style={{display:'flex',justifyContent:'space-between',gap:12,alignItems:'center',flexWrap:'wrap'}}><h2>آخر الإشعارات ({unread} غير مقروء)</h2>{unread>0&&<form action={markAllNotificationsRead}><button type="submit">تحديد الكل كمقروء</button></form>}</div>
    {notifications.length?<div>{notifications.map(item=><article key={item.id} style={{padding:'12px 0',borderTop:'1px solid var(--line, #ddd)',opacity:item.read_at?0.72:1}}><div style={{display:'flex',justifyContent:'space-between',gap:12,alignItems:'start'}}><div><strong>{item.title}</strong>{item.body&&<p>{item.body}</p>}<small>{new Date(item.created_at).toLocaleString('ar-EG')}</small></div>{!item.read_at&&<form action={markNotificationRead}><input type="hidden" name="id" value={item.id}/><button type="submit">مقروء</button></form>}</div><Link href={item.href}>فتح المادة</Link></article>)}</div>:<p>لا توجد إشعارات بعد. فعّل التفضيلات التي تهمك وستظهر هنا المواد الجديدة والبث المباشر.</p>}
   </section>
  </>}
  <div className="auth-links"><Link href="/account">حسابي</Link><Link href="/library">مكتبتي</Link><Link href="/">الرئيسية</Link></div>
 </AuthFrame>;
}
