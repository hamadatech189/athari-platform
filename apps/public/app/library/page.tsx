import {noIndex} from '../../lib/seo';
export const metadata=noIndex;
import Link from 'next/link';
import {Frame} from '../archive-ui';
import {ArchiveMasthead} from '../archive-masthead';
import {SavedMaterials} from './saved-materials';
import {RecentList,InstallButton} from '../experience-client';
import {LibraryWorkspace} from '../library-workspace';
import {supabase} from '../../lib/supabase';
import {href,type Entry} from '../../lib/archive';
import {requireAccount} from '../../lib/require-account';
export const dynamic='force-dynamic';
export default async function Page({searchParams}:{searchParams:Promise<{page?:string}>}){
 const sp=await searchParams;const page=Math.max(1,Math.min(1000,Number.parseInt(sp.page??'1',10)||1));const size=24;
 const user=await requireAccount('/library');const c=await supabase();
 const saved=user?await c.from('favorites').select('content_id').eq('user_id',user.id).order('created_at',{ascending:false}).range((page-1)*size,page*size):null;
 const more=(saved?.data?.length??0)>size;const ids=saved?.data?.slice(0,size).map(x=>x.content_id)??[];
 const r=ids.length?await c.from('content_items').select('id,kind,title,slug,summary,published_at').in('id',ids).eq('status','Published').is('deleted_at',null).or('published_at.is.null,published_at.lte.now'):null;
 const rows=(r?.data??[]) as Entry[];const ordered=ids.flatMap(id=>rows.filter(x=>x.id===id));
 const progress=user?await c.from('reading_progress').select('content_id,page_number,updated_at').eq('user_id',user.id).order('updated_at',{ascending:false}).limit(20):null;
 const bookIds=(progress?.data??[]).map(x=>x.content_id);
 const books=bookIds.length?await c.from('content_items').select('id,kind,title,slug,summary,published_at').in('id',bookIds).eq('kind','book').eq('status','Published').is('deleted_at',null).or('published_at.is.null,published_at.lte.now'):null;
 const bookRows=(books?.data??[]) as Entry[];
 const reading=(progress?.data??[]).flatMap(p=>{const book=bookRows.find(x=>x.id===p.content_id);return book?[{...book,page_number:p.page_number}]:[];});
 return <Frame><ArchiveMasthead title="مكتبتي" kind="library"/>
  <div className="c6-library-nav"><a className="c6-button" href="/offline.html">الدروس المحفوظة دون إنترنت</a><InstallButton/></div>
  <RecentList/>
  <section className="athari-library-reading"><h2>استكمال القراءة</h2>{!user?<p className="notice"><Link href="/login">سجل الدخول</Link> لمزامنة تقدم القراءة بين أجهزتك.</p>:reading.length?<div>{reading.map(item=><article key={item.id}><div><Link href={href(item)}>{item.title}</Link><small>آخر موضع محفوظ: الصفحة {item.page_number}</small></div><Link className="c6-button" href={href(item)}>استكمال القراءة</Link></article>)}</div>:<p className="muted">ستظهر هنا الكتب التي بدأت قراءتها.</p>}</section>
  <h2>المفضلة</h2>{!user?<p className="notice"><Link href="/login">سجل الدخول</Link> لحفظ المواد في حسابك.</p>:saved?.error||r?.error?<p role="alert">تعذر تحميل المفضلة.</p>:<SavedMaterials items={ordered.map(x=>({id:x.id,kind:x.kind,title:x.title,slug:x.slug,summary:x.summary}))}/>}
  {user&&<LibraryWorkspace favorites={ordered.map(x=>({id:x.id,kind:x.kind,title:x.title,slug:x.slug,summary:x.summary}))}/>}
  {user&&<nav className="archive-pages" aria-label="صفحات المفضلة">{page>1&&<Link href={`/library?page=${page-1}`}>السابق</Link>}<span>صفحة {page}</span>{more&&<Link href={`/library?page=${page+1}`}>التالي</Link>}</nav>}
 </Frame>;
}
