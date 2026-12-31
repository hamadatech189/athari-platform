import {StateCard} from '@athari/shared/ui';
import {requirePermission} from '../../../lib/access';
import {moderateComment,reviewReport} from './actions';

export const dynamic='force-dynamic';

export default async function CommunityPage({
 searchParams
}:{searchParams:Promise<{saved?:string;error?:string}>}) {
 const {c}=await requirePermission('community.manage');
 const q=await searchParams;
 const [commentsResult,reportsResult]=await Promise.all([
  c.from('content_comments').select('id,content_id,user_id,body,status,created_at').order('created_at',{ascending:false}).limit(100),
  c.from('content_reports').select('id,reporter_id,target_type,target_id,reason,status,admin_note,created_at').order('created_at',{ascending:false}).limit(100)
 ]);
 const comments=commentsResult.data??[];
 const reports=reportsResult.data??[];
 return <div>
  <h1>التعليقات والبلاغات</h1>
  <p className="m-muted">إدارة المراجعات والبلاغات الحقيقية الواردة من المنصة. التغييرات تقتصر على الحالات والملاحظات الإدارية.</p>
  {q.saved&&<p role="status" className="m-ok">تم حفظ المراجعة بنجاح.</p>}
  {(q.error||commentsResult.error||reportsResult.error)&&<p role="alert" className="m-error">تعذر تحميل بعض البيانات أو حفظها. راجع الاتصال والصلاحيات.</p>}
  <div className="m-grid" aria-label="ملخص المراجعات">
   <div className="m-stat"><span>تعليقات معروضة</span><strong>{comments.length}</strong></div>
   <div className="m-stat"><span>بانتظار الموافقة</span><strong>{comments.filter(x=>x.status==='pending').length}</strong></div>
   <div className="m-stat"><span>بلاغات معروضة</span><strong>{reports.length}</strong></div>
   <div className="m-stat"><span>بلاغات مفتوحة</span><strong>{reports.filter(x=>x.status==='open').length}</strong></div>
  </div>
  <h2>مراجعة التعليقات</h2>
  {comments.map(x=><article className="m-card" key={x.id}>
   <small className="m-muted">{new Date(x.created_at).toLocaleString('ar-EG')} · {x.status}</small>
   <p>{x.body}</p><small className="m-muted" dir="ltr">مادة: {x.content_id}</small>
   <form action={moderateComment} className="m-actions">
    <input type="hidden" name="id" value={x.id}/>
    <label>الحالة <select name="status" defaultValue={x.status}>
     <option value="pending">بانتظار المراجعة</option><option value="approved">اعتماد</option>
     <option value="rejected">رفض</option><option value="hidden">إخفاء</option>
    </select></label>
    <button type="submit">حفظ حالة التعليق</button>
   </form>
  </article>)}
  {!comments.length&&!commentsResult.error&&<p className="m-muted">لا توجد تعليقات حتى الآن.</p>}
  <h2>البلاغات</h2>
  {reports.map(x=><article className="m-card" key={x.id}>
   <small className="m-muted">{new Date(x.created_at).toLocaleString('ar-EG')} · {x.target_type} · {x.status}</small>
   <p>{x.reason}</p>
   <form action={reviewReport} className="m-form">
    <input type="hidden" name="id" value={x.id}/>
    <label>حالة البلاغ <select name="status" defaultValue={x.status}>
     <option value="open">مفتوح</option><option value="in_review">قيد المراجعة</option>
     <option value="resolved">تمت المعالجة</option><option value="dismissed">مستبعد</option>
    </select></label>
    <label>ملاحظات الإدارة<textarea name="admin_note" defaultValue={x.admin_note} maxLength={2000} rows={3}/></label>
    <button type="submit">حفظ مراجعة البلاغ</button>
   </form>
  </article>)}
  {!reports.length&&!reportsResult.error&&<StateCard title="لا توجد بلاغات حتى الآن" description="تظهر البلاغات الواردة عند استقبالها." />}
 </div>;
}
