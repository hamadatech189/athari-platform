import Link from 'next/link';
import {noIndex} from '../../lib/seo';
import {requireCompletedStudentProfile} from '../../lib/student-access';
import {archive} from '../../lib/archive';
import {AuthFrame} from '../auth-frame';
import {NotesEditor} from './notes-editor';
export const metadata=noIndex;
export const dynamic='force-dynamic';
export default async function Page({searchParams}:{searchParams:Promise<{content_id?:string}>}){
 const query=await searchParams;
 const requestedId=typeof query.content_id==='string'&&/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(query.content_id)?query.content_id:null;
 const {client,user}=await requireCompletedStudentProfile();
 const result=await client.from('student_notes').select('id,content_id,body,updated_at').eq('user_id',user.id).order('updated_at',{ascending:false}).limit(100);
 const notes=result.data??[];
 const ids=[...new Set([...notes.map(n=>n.content_id),...(requestedId?[requestedId]:[])])];
 const content=ids.length?await archive().from('content_items').select('id,kind,title,slug').in('id',ids).eq('status','Published').is('deleted_at',null):null;
 const byId=new Map((content?.data??[]).map(x=>[x.id,x]));
 const paths:Record<string,string>={book:'books',audio:'audio',video:'video',clip:'clips',fatwa:'fatwas',series:'series',transcript:'transcripts'};
 return <AuthFrame title="ملاحظاتي العلمية">
  <p>ملاحظات خاصة بحسابك، مرتبطة بالمواد المنشورة. لا تظهر للزوار أو للطلاب الآخرين.</p>
  {(result.error||content?.error)&&<p role="alert">تعذر تحميل بعض الملاحظات؛ تحقق من تحديث قاعدة البيانات.</p>}
  {requestedId&&byId.has(requestedId)&&!notes.some(note=>note.content_id===requestedId)&&<section className="auth-form"><h2>ملاحظة جديدة على: {byId.get(requestedId)?.title}</h2><NotesEditor contentId={requestedId} initial=""/></section>}
  {!result.error&&notes.length===0&&!requestedId&&<p>لا توجد ملاحظات محفوظة بعد. يمكنك بدء ملاحظة من رابط مادة علمية.</p>}
  {notes.map(note=>{const entry=byId.get(note.content_id);return <article key={note.id} className="auth-form" style={{padding:16,border:'1px solid var(--line)',borderRadius:12}}>
   <h2>{entry?.title??'مادة لم تعد متاحة'}</h2>
   {entry&&<Link href={`/${paths[entry.kind]??entry.kind}/~${entry.id}`}>فتح المادة</Link>}
   <NotesEditor contentId={note.content_id} initial={note.body}/>
   <small>آخر تعديل: {new Date(note.updated_at).toLocaleString('ar-EG')}</small>
  </article>;})}
  <div className="auth-links"><Link href="/account">حسابي</Link><Link href="/library">مكتبتي</Link></div>
 </AuthFrame>;
}
