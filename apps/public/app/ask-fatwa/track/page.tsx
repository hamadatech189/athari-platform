import {cookies} from 'next/headers';
import {createHash} from 'node:crypto';
import Link from 'next/link';
import {supabase} from '../../../lib/supabase';
import {noIndex} from '../../../lib/seo';
import {Frame} from '../../archive-ui';
import {trackFatwa} from '../../fatwa-actions';
export const metadata=noIndex;
export const dynamic='force-dynamic';
const labels:Record<string,string>={pending:'تم الاستلام',in_review:'قيد المراجعة',needs_info:'مطلوب معلومات إضافية',answered:'تمت الإجابة',published:'نُشرت الفتوى',rejected:'مرفوض',closed:'مغلق'};
export default async function Page({searchParams}:{searchParams:Promise<Record<string,string|undefined>>}){
 const q=await searchParams;const token=q.lookup?(await cookies()).get('athari-fatwa-tracking')?.value:undefined;
 const c=await supabase();
 const result=token&&/^[a-f0-9]{48}$/.test(token)?await c.rpc('fatwa_tracking_status',{p_tracking_hash:createHash('sha256').update(token).digest('hex')}).maybeSingle():null;
 const row=result?.data as {status:string;answer:string|null;created_at:string}|null|undefined;
 return <Frame><article className="panel"><h1>متابعة السؤال الشرعي</h1><p>أدخل رمز المتابعة الخاص الذي ظهر عند إرسال السؤال. لا تشاركه مع الآخرين.</p>
 <form className="auth-form" action={trackFatwa}><label>رمز المتابعة<input dir="ltr" name="tracking_code" required minLength={48} maxLength={48} autoComplete="off"/></label><button>متابعة</button></form>
 {q.invalid&&<p role="alert">رمز المتابعة غير صالح.</p>}{q.lookup&&!row&&<p role="status">{result?.error?'تعذر تحميل الحالة. حاول لاحقًا.':'لم يتم العثور على سؤال بهذا الرمز.'}</p>}
 {row&&<section className="notice"><h2>{labels[row.status]??'قيد المتابعة'}</h2><p>تاريخ الإرسال: {new Date(row.created_at).toLocaleDateString('ar-EG')}</p>{row.answer&&<p style={{whiteSpace:'pre-wrap'}}>{row.answer}</p>}</section>}
 <p><Link href="/ask-fatwa">إرسال سؤال جديد</Link></p></article></Frame>;
}
