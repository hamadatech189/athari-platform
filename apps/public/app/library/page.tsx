import {noIndex} from '../../lib/seo';
export const metadata=noIndex;
import Link from 'next/link';
import {Frame,Cards} from '../archive-ui';
import {RecentList,InstallButton} from '../experience-client';
import {LibraryWorkspace} from '../library-workspace';
import {supabase} from '../../lib/supabase';
import {archive,href,type Entry} from '../../lib/archive';
export const dynamic='force-dynamic';
export default async function Page({searchParams}:{searchParams:Promise<{page?:string}>}){
 const sp=await searchParams;const page=Math.max(1,Math.min(1000,Number.parseInt(sp.page??'1',10)||1));const size=24;
 const c=await supabase();const {data:{user}}=await c.auth.getUser();
 const profileResult=user?await c.from('profiles').select('display_name,phone,country,region,terms_accepted_at').eq('id',user.id).maybeSingle():null;
 const p=profileResult?.data;const workspaceEnabled=Boolean(!profileResult?.error&&user?.email_confirmed_at&&p?.terms_accepted_at&&p?.display_name?.trim()&&p?.phone?.trim()&&p?.country?.trim()&&p?.region?.trim());
 const saved=workspaceEnabled?await c.from('favorites').select('content_id').eq('user_id',user!.id).order('created_at',{ascending:false}).order('content_id',{ascending:true}).range((page-1)*size,page*size):null;
 const more=(saved?.data?.length??0)>size;const ids=saved?.data?.slice(0,size).map(x=>x.content_id)??[];
 const r=ids.length?await archive().from('content_items').select('id,kind,title,slug,summary,published_at').in('id',ids).eq('status','Published').is('deleted_at',null).or('published_at.is.null,published_at.lte.now'):null;
 const rows=(r?.data??[]) as Entry[];const ordered=ids.flatMap(id=>rows.filter(x=>x.id===id));
 const progress=workspaceEnabled&&user?await c.from('reading_progress').select('content_id,page_number,updated_at').eq('user_id',user.id).order('updated_at',{ascending:false}).limit(20):null;
 const bookIds=(progress?.data??[]).map(x=>x.content_id);
 const books=bookIds.length?await archive().from('content_items').select('id,kind,title,slug,summary,published_at').in('id',bookIds).eq('kind','book').eq('status','Published').is('deleted_at',null).or('published_at.is.null,published_at.lte.now'):null;
 const mediaProgress=workspaceEnabled?await c.from('media_progress').select('content_id,position_seconds,duration_seconds,updated_at').eq('user_id',user!.id).order('updated_at',{ascending:false}).limit(12):null;
 const mediaIds=(mediaProgress?.data??[]).map(x=>x.content_id);
 const mediaEntries=mediaIds.length?await archive().from('content_items').select('id,kind,title,slug,summary,published_at').in('id',mediaIds).in('kind',['audio','video','clip']).eq('status','Published').is('deleted_at',null).or('published_at.is.null,published_at.lte.now'):null;
 const mediaRows=(mediaEntries?.data??[]) as Entry[];
 const listening=(mediaProgress?.data??[]).flatMap(item=>{const entry=mediaRows.find(x=>x.id===item.content_id);return entry?[{...entry,position_seconds:item.position_seconds,duration_seconds:item.duration_seconds}]:[];});
 const bookRows=(books?.data??[]) as Entry[];
 const reading=(progress?.data??[]).flatMap(p=>{const book=bookRows.find(x=>x.id===p.content_id);return book?[{...book,page_number:p.page_number}]:[];});
 return <Frame><span className="eyebrow">مساحتك الشخصية</span><h1>مكتبتي</h1>
  <div className="c6-library-nav"><a className="c6-button" href="/offline.html">الدروس المحفوظة دون إنترنت</a><InstallButton/></div>
  <RecentList/>
  <section className="athari-library-reading"><h2>استكمال القراءة</h2>{!user?<p className="notice"><Link href="/login">سجل الدخول</Link> لمزامنة تقدم القراءة بين أجهزتك.</p>:!workspaceEnabled?<p className="notice"><Link href="/account?complete=1">استكمل بيانات حسابك</Link> لإظهار تقدم القراءة.</p>:progress?.error||books?.error?<p role="alert">تعذر تحميل سجل القراءة، حاول لاحقًا.</p>:reading.length?<div>{reading.map(item=><article key={item.id}><div><Link href={href(item)}>{item.title}</Link><small>آخر موضع محفوظ: الصفحة {item.page_number}</small></div><Link className="c6-button" href={href(item)}>استكمال القراءة</Link></article>)}</div>:<p className="muted">ستظهر هنا الكتب التي بدأت قراءتها.</p>}</section>
  {workspaceEnabled&&<section className="athari-library-reading" aria-labelledby="resume-media-title"><h2 id="resume-media-title">استكمال الاستماع والمشاهدة</h2>{mediaProgress?.error||mediaEntries?.error?<p role="alert">تعذر تحميل سجل المتابعة.</p>:listening.length?<div>{listening.map(item=><article key={item.id}><div><Link href={href(item)}>{item.title}</Link><small>آخر موضع محفوظ: {Math.floor(item.position_seconds/60)} دقيقة و{Math.floor(item.position_seconds%60)} ثانية</small></div><Link className="c6-button" href={href(item)}>فتح المادة واستكمالها</Link></article>)}</div>:<p className="muted">ستظهر هنا المواد التي بدأت الاستماع إليها أو مشاهدتها.</p>}</section>}
  <h2>المفضلة</h2>{!user?<p className="notice"><Link href="/login">سجل الدخول</Link> لحفظ المواد في حسابك.</p>:!workspaceEnabled?<p className="notice"><Link href="/account?complete=1">استكمل بيانات حسابك</Link> لإظهار المفضلة.</p>:saved?.error||r?.error?<p role="alert">تعذر تحميل المفضلة.</p>:<Cards rows={ordered}/>}
  {user&&!workspaceEnabled&&<p className="notice">لإنشاء قوائمك الخاصة ومتابعة الاستماع، <Link href="/account?complete=1">استكمل بيانات حسابك</Link> أولًا.</p>}
  {workspaceEnabled&&<LibraryWorkspace favorites={ordered.map(x=>({id:x.id,kind:x.kind,title:x.title,slug:x.slug,summary:x.summary}))}/>}
  {workspaceEnabled&&<nav className="archive-pages" aria-label="صفحات المفضلة">{page>1&&<Link href={`/library?page=${page-1}`}>السابق</Link>}<span>صفحة {page}</span>{more&&<Link href={`/library?page=${page+1}`}>التالي</Link>}</nav>}
 </Frame>;
}
