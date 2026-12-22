import Link from 'next/link';
import {noIndex} from '../../lib/seo';
import {requireCompletedStudentProfile} from '../../lib/student-access';
import {archive} from '../../lib/archive';
import {AuthFrame} from '../auth-frame';
import {NotesEditor} from './notes-editor';
export const metadata=noIndex;
export const dynamic='force-dynamic';
export default async function Page(){
 const {client,user}=await requireCompletedStudentProfile();
 const result=await client.from('student_notes').select('id,content_id,body,updated_at').eq('user_id',user.id).order('updated_at',{ascending:false}).limit(100);
 const notes=result.data??[];
 const ids=notes.map(n=>n.content_id);
 const content=ids.length?await archive().from('content_items').select('id,kind,title,slug').in('id',ids).eq('status','Published').is('deleted_at',null):null;
 const byId=new Map((content?.data??[]).map(x=>[x.id,x]));
 const paths:Record<string,string>={book:'books',audio:'audio',video:'video',clip:'clips',fatwa:'fatwas',series:'series',transcript:'transcripts'};
 return <AuthFrame title="ملاحظاتي العلمية">
  <p>ملاحظات خاصة بحسابك، مرتبطة بالمواد المنشورة. لا تظهر للزوار أو للطلاب الآخرين.</p>
  {(result.error||content?.error)&&<p role="alert">تعذر تحميل بعض الملاحظات؛ تحقق من تحديث قاعدة البيانات.</p>}
  {!result.error&&notes.length===0&&<p>لا توجد ملاحظات محفوظة بعد. أضف ملاحظة من مادة منشورة.</p>}
  {notes.map(note=>{const entry=byId.get(note.content_id);return <article key={note.id} className="auth-form" style={{padding:16,border:'1px solid var(--line)',borderRadius:12}}>
   <h2>{entry?.title??'مادة لم تعد متاحة'}</h2>
   {entry&&<Link href={`/${paths[entry.kind]??entry.kind}/~${entry.id}`}>فتح المادة</Link>}
   <NotesEditor contentId={note.content_id} initial={note.body}/>
   <small>آخر تعديل: {new Date(note.updated_at).toLocaleString('ar-EG')}</small>
  </article>;})}
  <div className="auth-links"><Link href="/account">حسابي</Link><Link href="/library">مكتبتي</Link></div>
 </AuthFrame>;
}
