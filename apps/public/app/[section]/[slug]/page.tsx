export const dynamic = 'force-dynamic';
import Link from 'next/link';
import {cache} from 'react';
import {publicMetadata,noIndex} from '../../../lib/seo';
import {notFound} from 'next/navigation';
import {archive,asset,list,sections,validSection,href,type Entry} from '../../../lib/archive';
import {Frame,Cards} from '../../archive-ui';
import {AudioPlayer,VideoPlayer,Transcript,ShareButton,YouTubePlayer} from '../../players';
import {BookReader} from '../../book-reader';
import {TrackButtons,FavoriteButton,SeriesQueueButton} from '../../experience-client';
import {Engagement} from '../../engagement';
import {fatwaArticle} from '../../../lib/fatwa-seo';

type ArchiveDetail={
  id:string;kind:string;title:string;slug:string;summary:string|null;description:string|null;
  speaker:string|null;category_id:string|null;cover_id:string|null;allow_download:boolean;published_at:string|null;
};
type TimedSegment={start_seconds:number;text:string};
const kinds={audio:'audio',video:'video',books:'book',transcripts:'transcript',clips:'clip',fatwas:'fatwa'} as const;
const readSeries=cache(async(slug:string)=>archive().from('scientific_series').select('*').eq('slug',slug).eq('status','Published').is('deleted_at',null).maybeSingle());
const readDetail=cache(async(kind:string,slug:string)=>archive().rpc('archive_detail_lookup',{p_kind:kind,p_key:slug}).maybeSingle().overrideTypes<ArchiveDetail|null,{merge:false}>());
const readFatwa=cache(async(id:string)=>archive().from('fatwas').select('*').eq('content_id',id).maybeSingle());

export async function generateMetadata({params}:{params:Promise<{section:string;slug:string}>}){
  const {section,slug:raw}=await params;
  let slug=raw;
  try{if(raw.includes('%'))slug=decodeURIComponent(raw);}catch{return noIndex;}
  if(!validSection(section))return noIndex;
  if(section==='series'){
    const {data,error}=await readSeries(slug);
    return !error&&data?publicMetadata(`/series/${encodeURIComponent(data.slug)}`,data.title,data.description):noIndex;
  }
  const {data,error}=await readDetail(kinds[section],slug);
  if(error||!data)return noIndex;
  if(section==='fatwas'){
    const f=await readFatwa(data.id);
    if(f.error||!f.data)return noIndex;
    return publicMetadata(`/fatwas/${encodeURIComponent(data.slug)}`,f.data.question.slice(0,160),data.summary?.trim()||f.data.answer);
  }
  return publicMetadata(`/${section}/${encodeURIComponent(data.slug)}`,data.title,data.summary||data.description);
}

export default async function Page({params}:{params:Promise<{section:string;slug:string}>}){
  const {section,slug:rawSlug}=await params;
  let slug=rawSlug;
  try{if(rawSlug.includes('%'))slug=decodeURIComponent(rawSlug);}catch{notFound();}
  if(!validSection(section))notFound();
  const c=archive();
  if(section==='series'){
    const {data:s,error}=await readSeries(slug);
    if(error)throw new Error('تعذر قراءة السلسلة');
    if(!s)notFound();
    const seriesCover=await asset(s.cover_id).catch(()=>null);
    const {data:episodes,error:e}=await c.from('series_episodes').select('id,position,title').eq('series_id',s.id).order('position');
    if(e)throw new Error('تعذر قراءة الحلقات');
    return <Frame><Link href="/series">السلاسل العلمية</Link><h1>{s.title}</h1>{seriesCover?.mime_type.startsWith('image/')&&<div className="archive-cover" role="img" aria-label="غلاف السلسلة" style={{backgroundImage:`url(${JSON.stringify(seriesCover.url)})`}}/>}<p className="muted">{s.speaker}</p><p className="archive-prose">{s.description}</p><SeriesQueueButton id={s.id}/><h2>الحلقات ({episodes.length})</h2>{episodes.length?<ol className="archive-episodes">{episodes.map(ep=><li key={ep.id}><Link href={`/series/${encodeURIComponent(slug)}/${ep.position}`}>{ep.position}. {ep.title}</Link></li>)}</ol>:<p className="notice">لم تضاف حلقات بعد.</p>}</Frame>;
  }

  const kind=kinds[section];
  const {data:item,error}=await readDetail(kind,slug);
  if(error){console.error('ARCHIVE_DETAIL_ERROR',{section,slug,code:error.code,message:error.message,details:error.details,hint:error.hint});throw new Error('تعذر قراءة المادة');}
  if(!item){console.warn('ARCHIVE_DETAIL_NOT_FOUND',{section,slug,rawSlug});notFound();}
  const table={audio:'audio_lessons',video:'video_lessons',book:'books',transcript:'transcripts',clip:'daawa_clips',fatwa:'fatwas'}[kind];
  const {data:d,error:de}=await c.from(table).select('*').eq('content_id',item.id).maybeSingle();
  if(de)throw new Error('تعذر قراءة التفاصيل');
  const [cover,media,transcriptPdf,transcriptAudio]=await Promise.all([
    asset(item.cover_id),
    kind==='transcript'?Promise.resolve(null):asset(d?.asset_id??d?.attachment_id??null),
    kind==='transcript'?asset(d?.pdf_asset_id??null):Promise.resolve(null),
    kind==='transcript'?asset(d?.audio_asset_id??null):Promise.resolve(null)
  ]);

  const related=await c.from('content_items').select('id,kind,title,slug,summary,published_at').eq('kind',kind).eq('status','Published').is('deleted_at',null).neq('id',item.id).or('published_at.is.null,published_at.lte.now').order('published_at',{ascending:false}).limit(3);
  if(related.error)throw new Error('تعذر قراءة المواد ذات الصلة');
  let relatedRows=(related.data??[]) as Entry[];
  if(kind==='book'){
    const relations=await c.from('content_relations').select('related_content_id,display_order').eq('content_id',item.id).order('display_order').limit(30);
    if(relations.error)throw new Error('تعذر قراءة المواد المرتبطة بالكتاب');
    const ids=(relations.data??[]).map(row=>row.related_content_id);
    if(ids.length){
      const selected=await c.from('content_items').select('id,kind,title,slug,summary,published_at').in('id',ids).eq('status','Published').is('deleted_at',null).or('published_at.is.null,published_at.lte.now');
      if(selected.error)throw new Error('تعذر قراءة المواد المرتبطة بالكتاب');
      const byId=new Map(((selected.data??[]) as Entry[]).map(row=>[row.id,row]));
      relatedRows=ids.flatMap(id=>byId.has(id)?[byId.get(id)!]:[]);
    }
  }
  const fatwaRelated=kind==='fatwa'&&d?await list('fatwa',{q:String(d.question??item.title).slice(0,200),sort:'relevance'},5).catch(()=>null):null;
  if(fatwaRelated)relatedRows=fatwaRelated.rows.filter(x=>x.id!==item.id).slice(0,3);

  const category=kind==='book'&&item.category_id?await c.from('categories').select('id,name,parent_id').eq('id',item.category_id).maybeSingle():null;
  const relatedLesson=kind==='transcript'&&d?.related_content_id?await c.from('content_items').select('id,kind,title,slug,summary,published_at').eq('id',d.related_content_id).eq('status','Published').is('deleted_at',null).or('published_at.is.null,published_at.lte.now').maybeSingle():null;
  const relatedSeries=kind==='transcript'&&d?.related_series_id?await c.from('scientific_series').select('id,title,slug').eq('id',d.related_series_id).eq('status','Published').is('deleted_at',null).maybeSingle():null;
  const relatedEpisode=kind==='transcript'&&d?.related_episode_id?await c.from('series_episodes').select('position,title').eq('id',d.related_episode_id).maybeSingle():null;
  const timedSegments=Array.isArray(d?.timed_segments)?d.timed_segments as TimedSegment[]:[];

  return <Frame>
    <Link href={`/${section}`}>{sections[section].title}</Link>
    <article className="panel archive-detail">
      <Engagement kind="view" target={item.id}/>
      <h1>{kind==='fatwa'&&d?d.question:item.title}</h1>
      {cover&&cover.mime_type.startsWith('image/')&&<div className="archive-cover" role="img" aria-label="غلاف المادة" style={{backgroundImage:`url(${JSON.stringify(cover.url)})`}}/>}
      <ShareButton/><FavoriteButton id={item.id}/>
      <p className="muted">{item.speaker}{item.published_at?` · ${new Date(item.published_at).toLocaleDateString('ar-EG')}`:''}</p>
      <p>{item.summary}</p>
      {kind==='book'&&d&&<section className="athari-book-metadata">
        {d.author&&<p><strong>المؤلف:</strong> {d.author}</p>}
        {d.editor&&<p><strong>المحقق / المراجع:</strong> {d.editor}</p>}
        {d.publisher&&<p><strong>الناشر:</strong> {d.publisher}</p>}
        {d.page_count&&<p><strong>عدد الصفحات:</strong> {d.page_count}</p>}
        {d.issued_on&&<p><strong>تاريخ الإصدار:</strong> {d.issued_on}</p>}
        {category?.data?.name&&<p><strong>التصنيف:</strong> {category.data.name}</p>}
        {d.source&&<p><strong>المصدر:</strong> {d.source}</p>}
        {d.rights_note&&<p><strong>الحقوق:</strong> {d.rights_note}</p>}
      </section>}
      {media?.duration_seconds!=null&&<p>المدة: {Math.round(media.duration_seconds/60)} دقيقة</p>}
      {d?.recorded_on&&<p>تاريخ التسجيل: {d.recorded_on}</p>}
      <p className="archive-prose">{item.description}</p>
      {!d?<p className="notice">تفاصيل المادة غير متاحة حاليًا.</p>:<>
        {kind==='fatwa'&&<section className="fatwa-answer"><script type="application/ld+json" dangerouslySetInnerHTML={{__html:fatwaArticle({id:item.id,question:String(d.question),answer:String(d.answer),summary:item.summary,published:item.published_at,author:item.speaker})}}/><span className="eyebrow">الفتوى الموثقة</span><h2>الإجابة التفصيلية</h2><div className="archive-prose fatwa-prose">{d.answer}</div><div className="fatwa-source"><strong>المصدر: {d.source}</strong>{d.reference&&<p>المرجع: {d.reference}</p>}{d.issued_on&&<p>تاريخ الفتوى: {d.issued_on}</p>}</div></section>}
        {kind==='transcript'&&<>
          <Transcript body={String(d.body??'')} segments={timedSegments} audioSrc={transcriptAudio?.mime_type.startsWith('audio/')?transcriptAudio.url:undefined}/>
          {transcriptPdf?.mime_type==='application/pdf'&&<section><h2>نسخة PDF من التفريغ</h2><iframe title="ملف PDF للتفريغ" className="archive-pdf" src={transcriptPdf.url}/>{item.allow_download&&<p><a className="archive-link" href={transcriptPdf.originalUrl} download>تحميل ملف التفريغ</a></p>}</section>}
          {relatedLesson?.data&&<p className="athari-related-link"><strong>الدرس المرتبط:</strong> <Link href={href(relatedLesson.data as Entry)}>{relatedLesson.data.title}</Link></p>}
          {relatedSeries?.data&&<p className="athari-related-link"><strong>السلسلة العلمية:</strong> <Link href={`/series/${encodeURIComponent(relatedSeries.data.slug)}`}>{relatedSeries.data.title}</Link>{relatedEpisode?.data&&<> — الحلقة {relatedEpisode.data.position}: {relatedEpisode.data.title}</>}</p>}
        </>}
        {kind==='book'&&<>
          {media?.mime_type==='application/pdf'?<BookReader contentId={item.id} src={media.url} title={item.title}/>:<p className="notice">ملف PDF غير متاح للقراءة حاليًا.</p>}
          {typeof d.searchable_text==='string'&&d.searchable_text.trim()&&<details className="athari-book-text"><summary>عرض النص العلمي القابل للبحث</summary><div className="archive-prose">{d.searchable_text}</div></details>}
        </>}
        {media&&<>
          {kind==='audio'&&media.mime_type.startsWith('audio/')?<TrackButtons track={{id:item.id,title:item.title}} offline={item.allow_download}/>:
          (kind==='video'||kind==='clip')&&media.provider==='youtube'?<YouTubePlayer id={media.object_path} title={item.title}/>:
          (kind==='video'||kind==='clip')&&media.mime_type.startsWith('video/')?<VideoPlayer src={media.url} id={item.id} poster={cover?.url??media.posterUrl} originalSrc={media.originalUrl} optimized={media.optimized}/>:
          kind==='fatwa'&&media.provider==='youtube'?<YouTubePlayer id={media.object_path} title={item.title}/>:
          kind==='fatwa'&&media.mime_type.startsWith('audio/')?<AudioPlayer src={media.url} id={item.id}/>:
          kind==='fatwa'&&media.mime_type.startsWith('video/')?<VideoPlayer src={media.url} id={item.id}/>:
          kind==='fatwa'&&media.mime_type.startsWith('image/')?<a href={media.url} target="_blank" rel="noreferrer">عرض صورة المصدر</a>:null}
          {item.allow_download&&media.provider!=='youtube'&&<a className="archive-link" href={media.originalUrl} download>فتح الملف للتحميل</a>}
        </>}
        {['audio','video','clip'].includes(kind)&&!media&&<p className="notice">ملف المادة غير متاح للتشغيل حاليًا.</p>}
      </>}
    </article>
    {relatedRows.length>0&&<section className="section-block"><h2>{kind==='fatwa'?'فتاوى ذات صلة':kind==='book'?'مواد علمية مرتبطة':'مواد أخرى'}</h2><Cards rows={relatedRows}/></section>}
  </Frame>;
}
