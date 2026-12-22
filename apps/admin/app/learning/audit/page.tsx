import Link from 'next/link';
import {requireOwner} from '../../../lib/access';
export const dynamic='force-dynamic';
export default async function Page(){
 const {c}=await requireOwner();
 const {data,error}=await c.from('learning_admin_audit').select('id,actor_id,entity_table,entity_id,operation,happened_at').order('happened_at',{ascending:false}).limit(100);
 const labels:Record<string,string>={learning_courses:'الدورات',learning_lessons:'الدروس',learning_exams:'الاختبارات',learning_questions:'الأسئلة'};
 const actions:Record<string,string>={INSERT:'إنشاء',UPDATE:'تعديل',DELETE:'حذف'};
 return <main className="admin-shell"><section className="panel admin-panel"><Link href="/learning">العودة لإدارة التعلم</Link><h1>سجل عمليات إدارة التعلم</h1><p>آخر 100 عملية، للمالك بعد التحقق الثنائي فقط. السجل لا يعرض نصوص الأسئلة ولا مفاتيح الإجابات.</p>
 {error?<p role="alert">تعذر تحميل السجل. تحقق من تطبيق ترحيلة التدقيق والصلاحيات.</p>:!data?.length?<p>لا توجد عمليات مسجلة بعد.</p>:<div style={{overflowX:'auto'}}><table><thead><tr><th>التوقيت</th><th>العملية</th><th>القسم</th><th>معرف العنصر</th><th>معرف المنفذ</th></tr></thead><tbody>{data.map(x=><tr key={x.id}><td><time dateTime={x.happened_at}>{new Date(x.happened_at).toLocaleString('ar-EG')}</time></td><td>{actions[x.operation]??x.operation}</td><td>{labels[x.entity_table]??x.entity_table}</td><td dir="ltr">{x.entity_id}</td><td dir="ltr">{x.actor_id??'إجراء نظامي'}</td></tr>)}</tbody></table></div>}</section></main>;
}
