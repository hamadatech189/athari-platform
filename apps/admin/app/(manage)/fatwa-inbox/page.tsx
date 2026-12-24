import {requirePermission} from '../../../lib/access';
import {reviewFatwa} from '../module-actions';
export const dynamic='force-dynamic';
export default async function FatwaInbox({searchParams}:{searchParams:Promise<Record<string,string|undefined>>}){
 const {c}=await requirePermission('fatwa_inbox.manage');const q=await searchParams;
 const {data,error}=await c.from('fatwa_submissions').select('*').order('created_at',{ascending:false}).limit(200);
 return <><h1>صندوق أسئلة الزوار</h1><p>راجع الأسئلة، حدّد حالتها، واكتب الرد ومصدره. عند اختيار «منشور» تُنشأ مادة فتوى عامة في الأرشيف في معاملة واحدة.</p>{q.saved&&<p role="status">تم تحديث حالة السؤال.</p>}{(q.error||error)&&<p role="alert" className="m-error">تعذر تحميل الأسئلة أو حفظ التعديل.</p>}
 {(data??[]).map(item=><section className="m-card" key={item.id}><div className="m-actions"><strong>{item.topic}</strong><span>{item.status}</span></div><p><b>السائل:</b> {item.full_name} — <a href={`mailto:${item.email}`}>{item.email}</a> {item.phone&&` · ${item.phone}`}</p><p>{new Date(item.created_at).toLocaleString('ar-EG')}</p><h3>{item.question}</h3><form action={reviewFatwa} className="m-form"><input type="hidden" name="id" value={item.id}/><label>الرد<textarea name="answer" rows={6} defaultValue={item.answer??''}/></label><label>مصدر الإجابة (مطلوب عند النشر)<input name="source" defaultValue="إجابة إدارة الفتوى"/></label><label>المرجع<input name="reference" defaultValue=""/></label><label>الحالة<select name="status" defaultValue={item.status}><option value="pending">جديد</option><option value="in_review">قيد المراجعة</option><option value="answered">تمت الإجابة</option><option value="published">منشور</option><option value="rejected">مرفوض</option></select></label><button>حفظ المراجعة</button></form></section>)}
 {!data?.length&&!error&&<p>لا توجد أسئلة واردة حتى الآن.</p>}</>;
}
