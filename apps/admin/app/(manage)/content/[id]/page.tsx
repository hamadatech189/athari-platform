import Link from 'next/link';
import {notFound} from 'next/navigation';
import {requireAdmin,can} from '../../../../lib/access';
import {checked,kinds,tables,isKind,type Kind,statuses} from '../../../../lib/manage';
import {saveContent,contentStatus} from '../../actions';
import {Notice} from '../../content-list';
import {z} from 'zod';
import {FilePicker} from '../../file-picker';

type Fields=Record<string,unknown>;
const str=(r:Fields,k:string)=>String(r[k]??'');
function Input({r,k,label,type='text',required=false}:{r:Fields;k:string;label:string;type?:string;required?:boolean}){
  return <label>{label}<input name={k} type={type} defaultValue={str(r,k)} required={required}/></label>;
}
function Area({r,k,label,required=false,maxLength}:{r:Fields;k:string;label:string;required?:boolean;maxLength?:number}){
  return <label>{label}<textarea name={k} defaultValue={str(r,k)} required={required} maxLength={maxLength}/></label>;
}
const bookRootSlugs=['books-tawhid-aqidah','books-fiqh-usul','books-hadith-uloom','books-tazkiyah-suluk','books-firaq-milal-nihal'];
function timedSegmentsText(value:unknown){
  if(!Array.isArray(value))return '';
  return value.flatMap((entry)=>{
    if(!entry||typeof entry!=='object')return [];
    const row=entry as {start_seconds?:unknown;text?:unknown};
    const seconds=Number(row.start_seconds);
    if(!Number.isFinite(seconds)||typeof row.text!=='string')return [];
    const total=Math.max(0,Math.floor(seconds));
    const time=[Math.floor(total/3600),Math.floor(total/60)%60,total%60].map(n=>String(n).padStart(2,'0')).join(':');
    return [`${time} | ${row.text}`];
  }).join('\n');
}

export default async function Page({params,searchParams}:{params:Promise<{id:string}>;searchParams:Promise<Record<string,string|string[]|undefined>>}){
  const {id}=await params;
  const sp=await searchParams;
  const identity=await requireAdmin();
  const {c,role,user}=identity;
  const fresh=id==='new';
  let r:Fields={speaker:'الشيخ إمام بن علي الأثري'},d:Fields={};
  let kind:Kind='fatwa';
  if(fresh){
    if(typeof sp.kind==='string'&&isKind(sp.kind))kind=sp.kind;
    if(!can(identity,`content.manage.${kind}`))notFound();
  }else{
    if(!z.string().uuid().safeParse(id).success)notFound();
    let q=c.from('content_items').select('*').eq('id',id).is('deleted_at',null);
    if(role==='PUBLISHER'&&!can(identity,'content.edit_all')&&!can(identity,'content.view_all'))q=q.eq('created_by',user.id);
    const row=checked(await q.maybeSingle());
    if(!row||!isKind(row.kind)||(!can(identity,`content.manage.${row.kind}`)&&!can(identity,'content.review')))notFound();
    r=row;
    kind=row.kind;
    d=checked(await c.from(tables[kind]).select('*').eq('content_id',id).maybeSingle())??{};
  }

  const [cats,tags,media,related,links,seriesRows,episodeRows,materials,relationRows]=await Promise.all([
    c.from('categories').select('id,name,slug,parent_id').order('name'),
    c.from('tags').select('id,name').order('name'),
    c.from('media_assets').select('id,object_path,mime_type,provider').eq('status','Ready').order('created_at',{ascending:false}).limit(300),
    kind==='transcript'?c.from('content_items').select('id,title').is('deleted_at',null).in('kind',['audio','video']).order('title').limit(300):Promise.resolve({data:[],error:null}),
    fresh?Promise.resolve({data:[],error:null}):c.from('content_tags').select('tag_id').eq('content_id',id),
    kind==='transcript'?c.from('scientific_series').select('id,title,slug,status').is('deleted_at',null).order('title').limit(300):Promise.resolve({data:[],error:null}),
    kind==='transcript'?c.from('series_episodes').select('id,series_id,position,title').order('position').limit(1000):Promise.resolve({data:[],error:null}),
    kind==='book'?c.from('content_items').select('id,title,kind,status').is('deleted_at',null).order('title').limit(500):Promise.resolve({data:[],error:null}),
    fresh||kind!=='book'?Promise.resolve({data:[],error:null}):c.from('content_relations').select('related_content_id').eq('content_id',id)
  ]);
  const categories=checked(cats)??[];
  const allTags=checked(tags)??[];
  const assets=checked(media)??[];
  const rel=checked(related)??[];
  const selectedTags=new Set((checked(links)??[]).map(x=>x.tag_id));
  const series=checked(seriesRows)??[];
  const episodes=checked(episodeRows)??[];
  const relatedMaterials=checked(materials)??[];
  const selectedRelated=new Set((checked(relationRows)??[]).map(x=>x.related_content_id));
  const bookRootIds=new Set(categories.filter(x=>bookRootSlugs.includes(x.slug)).map(x=>x.id));
  const bookCategoryIds=new Set(bookRootIds);
  let expanded=true;
  while(expanded){
    expanded=false;
    for(const category of categories){
      if(category.parent_id&&bookCategoryIds.has(category.parent_id)&&!bookCategoryIds.has(category.id)){
        bookCategoryIds.add(category.id);expanded=true;
      }
    }
  }
  const bookCategories=categories.filter(x=>bookCategoryIds.has(x.id));
  const categoryDepth=(categoryId:string)=>{
    let depth=0,current=categories.find(x=>x.id===categoryId),guard=0;
    while(current?.parent_id&&guard++<20){depth++;current=categories.find(x=>x.id===current?.parent_id);}
    return depth;
  };
  const youtubeKind=kind==='video'||kind==='clip';
  const existingYoutube=assets.find(a=>a.id===d.asset_id&&a.provider==='youtube');
  const fileKind=['audio','video','clip','book'].includes(kind);
  const mediaSelect=(key:string,label:string,filter:(mime:string)=>boolean,source:Fields)=>{
    const accept=key==='cover_id'?'image/jpeg,image/png,image/webp'
      :key==='pdf_asset_id'?'application/pdf':key==='attachment_id'?'application/pdf,image/jpeg,image/png,image/webp,audio/mpeg,audio/mp4'
      :key==='audio_asset_id'?'audio/mpeg,audio/mp4,audio/wav,audio/x-wav'
      :kind==='book'?'application/pdf':kind==='audio'?'audio/mpeg,audio/mp4,audio/wav,audio/x-wav':'video/mp4,video/webm';
    return <FilePicker field={key} label={label} current={str(source,key)} options={assets.filter(a=>filter(a.mime_type)).map(a=>({id:String(a.id),name:a.provider==='youtube'?`YouTube — ${a.object_path}`:String(a.object_path)}))} accept={accept}/>;
  };
  const currentCategory=categories.find(x=>x.id===str(r,'category_id'));
  const bookOptions=bookCategories.map(x=>({id:x.id,name:`${'— '.repeat(categoryDepth(x.id))}${x.name}`}));
  if(kind==='book'&&currentCategory&&!bookOptions.some(x=>x.id===currentCategory.id))bookOptions.push({id:currentCategory.id,name:`التصنيف الحالي: ${currentCategory.name}`});

  return <>
    <h1>{fresh?'إضافة':'مراجعة / تحرير'} — {kinds[kind]}</h1>
    <Notice params={sp}/>
    {!fresh&&<p>الحالة: {statuses[str(r,'status') as keyof typeof statuses]}</p>}
    {!can(identity,`content.manage.${kind}`)&&<article className="m-card">
      <h2>{str(r,'title')}</h2><p>{str(r,'summary')}</p><div>{str(r,'description')}</div>
      {kind==='fatwa'&&<><h3>السؤال</h3><p>{str(d,'question')}</p><h3>الإجابة</h3><p>{str(d,'answer')}</p><p>المصدر: {str(d,'source')} {str(d,'reference')}</p></>}
      {kind==='article'&&<><h3>نص الفائدة</h3><div>{str(d,'body')}</div><p>{str(d,'source')}</p></>}
      {kind==='transcript'&&<><h3>نص التفريغ</h3><div>{str(d,'body')}</div></>}
      {kind==='book'&&<p>المؤلف: {str(d,'author')} — المحقق: {str(d,'editor')}</p>}
      {['audio','video','clip'].includes(kind)&&<p>معرّف ملف الوسائط: {str(d,'asset_id')}</p>}
    </article>}
    {can(identity,`content.manage.${kind}`)&&<form className="m-form m-card" action={saveContent}>
      <input type="hidden" name="kind" value={kind}/>
      <input type="hidden" name="id" value={fresh?'':id}/>
      <Input r={r} k="title" label="العنوان" required/>
      <input type="hidden" name="slug" value={str(r,'slug')}/>
      <p className="m-muted">يتم إنشاء رابط المادة تلقائيًا.</p>
      <Input r={r} k="speaker" label="اسم الشيخ / المحاضر" required/>
      <Area r={r} k="summary" label="الوصف المختصر" maxLength={5000}/>
      <Area r={r} k="description" label="الوصف التفصيلي" maxLength={100000}/>
      <label>{kind==='book'?'التصنيف الرئيسي أو الفرعي للكتاب':'التصنيف'}
        <select name="category_id" defaultValue={str(r,'category_id')}>
          <option value="">بدون تصنيف</option>
          {(kind==='book'?bookOptions:categories.map(x=>({id:x.id,name:x.name}))).map(x=><option key={x.id} value={x.id}>{x.name}</option>)}
        </select>
      </label>
      {mediaSelect('cover_id','صورة الغلاف (اختياري)',m=>m.startsWith('image/'),r)}
      <label><span><input type="checkbox" name="allow_download" defaultChecked={Boolean(r.allow_download)}/> إظهار خيار التحميل</span></label>
      {youtubeKind&&<>
        <label>رابط فيديو YouTube<input name="youtube_url" type="url" placeholder="https://www.youtube.com/watch?v=..." defaultValue={existingYoutube?`https://www.youtube.com/watch?v=${existingYoutube.object_path}`:''}/></label>
        <p className="m-muted">الصق رابط فيديو عام أو غير مدرج يسمح بالتضمين. الرابط له الأولوية على الملف القديم. اتركه فارغًا لاستخدام الملف المرفوع.</p>
      </>}
      {fileKind&&<>
        {mediaSelect('asset_id',youtubeKind?'ملف قديم أو بديل (اختياري)':'ملف المادة PDF',m=>kind==='book'?m==='application/pdf':m.startsWith(kind==='audio'?'audio/':'video/'),d)}
        <p className="m-muted">{youtubeKind?'إذا أدخلت رابط YouTube فلا تحتاج إلى رفع ملف هنا.':'اختر ملف PDF وانتظر اكتمال الرفع ثم احفظ الكتاب.'}</p>
      </>}
      {(kind==='audio'||kind==='video')&&<Input r={d} k="recorded_on" label="تاريخ التسجيل" type="date"/>}
      {kind==='video'&&<Input r={d} k="quality" label="الجودة"/>}
      {kind==='book'&&<>
        <h2>البيانات الببليوغرافية</h2>
        <Input r={d} k="author" label="المؤلف" required/>
        <Input r={d} k="editor" label="المحقق أو المراجع"/>
        <Input r={d} k="publisher" label="الناشر"/>
        <div className="m-grid"><Input r={d} k="page_count" label="عدد الصفحات" type="number"/><Input r={d} k="issued_on" label="تاريخ الإصدار" type="date"/><Input r={d} k="display_order" label="ترتيب الظهور" type="number"/></div>
        <Area r={d} k="source" label="بيانات المصدر" maxLength={1000}/>
        <Area r={d} k="rights_note" label="بيانات الحقوق / الترخيص" maxLength={2000}/>
        <Area r={d} k="searchable_text" label="النص القابل للبحث (اختياري — يُستخدم لفهرسة محتوى الكتاب)" maxLength={2000000}/>
        <fieldset><legend>مواد علمية مرتبطة بالكتاب (حتى 30 مادة)</legend>
          {relatedMaterials.filter(x=>x.id!==id).map(x=><label key={x.id}><input type="checkbox" name="related_content_ids" value={x.id} defaultChecked={selectedRelated.has(x.id)}/>{x.title} <small>({kinds[x.kind as Kind]??x.kind} — {x.status==='Published'?'منشور':'غير منشور'})</small></label>)}
          {!relatedMaterials.length&&<p>لا توجد مواد متاحة للربط.</p>}
        </fieldset>
      </>}
      {kind==='transcript'&&<>
        <h2>بيانات التفريغ</h2>
        <Area r={d} k="body" label="النص الكامل للتفريغ" required maxLength={500000}/>
        <label>الدرس الصوتي أو المرئي المرتبط
          <select name="related_content_id" defaultValue={str(d,'related_content_id')}><option value="">بدون ارتباط</option>{rel.map(x=><option key={x.id} value={x.id}>{x.title}</option>)}
            {str(d,'related_content_id')&&!rel.some(x=>x.id===str(d,'related_content_id'))&&<option value={str(d,'related_content_id')}>الدرس المرتبط حاليًا</option>}
          </select>
        </label>
        <label>السلسلة العلمية المرتبطة
          <select name="related_series_id" defaultValue={str(d,'related_series_id')}><option value="">بدون سلسلة</option>{series.map(x=><option key={x.id} value={x.id}>{x.title}</option>)}</select>
        </label>
        <label>حلقة السلسلة (اختياري)
          <select name="related_episode_id" defaultValue={str(d,'related_episode_id')}><option value="">بدون حلقة محددة</option>{episodes.map(x=><option key={x.id} value={x.id}>{series.find(s=>s.id===x.series_id)?.title??'سلسلة'} — {x.position}. {x.title}</option>)}</select>
        </label>
        {mediaSelect('pdf_asset_id','ملف PDF للتفريغ (اختياري)',m=>m==='application/pdf',d)}
        {mediaSelect('audio_asset_id','التسجيل الصوتي الأصلي (اختياري)',m=>m.startsWith('audio/'),d)}
        <Area r={{timed_segments_text:timedSegmentsText(d.timed_segments)}} k="timed_segments_text" label="الفقرات المرتبطة بالتوقيت (سطر لكل فقرة: 00:00:00 | النص)" maxLength={200000}/>
        <p className="m-muted">التوقيت يقبل HH:MM:SS أو MM:SS. اترك الحقل فارغًا إذا لم تتوفر بيانات توقيت دقيقة.</p>
      </>}
      {kind==='article'&&<>
        <h2>الفائدة المكتوبة</h2>
        <Area r={d} k="body" label="النص الكامل" required maxLength={500000}/>
        <Input r={d} k="author" label="الكاتب"/>
        <Input r={d} k="source" label="المصدر الموثق" required/>
        <Input r={d} k="reference" label="المرجع"/>
        <Input r={d} k="issued_on" label="التاريخ" type="date"/>
        <Input r={d} k="reading_minutes" label="مدة القراءة بالدقائق" type="number"/>
      </>}
      {kind==='fatwa'&&<>
        <p className="m-muted">اكتب السؤال بصياغته الكاملة، وضع الخلاصة الموثقة في الملخص، والإجابة بالنص الكامل مع مصدرها. لا تنسب للشيخ إجابة غير موثقة.</p>
        <Area r={d} k="question" label="السؤال" required/><Area r={d} k="answer" label="الإجابة الموثقة" required/>
        <Input r={d} k="source" label="المصدر (إلزامي)" required/><Input r={d} k="reference" label="المرجع"/><Input r={d} k="issued_on" label="تاريخ الفتوى" type="date"/>
        {mediaSelect('attachment_id','مرفق المصدر',m=>m==='application/pdf'||m.startsWith('image/')||m.startsWith('audio/')||m.startsWith('video/'),d)}
        <label>رابط YouTube للمصدر (اختياري، يستبدل المرفق عند إدخاله)<input name="youtube_url" type="url" placeholder="https://www.youtube.com/watch?v=..."/></label>
      </>}
      <fieldset><legend>الكلمات المفتاحية</legend>{allTags.map(t=><label key={t.id}><input name="tags" type="checkbox" value={t.id} defaultChecked={selectedTags.has(t.id)}/>{t.name}</label>)}{!allTags.length&&<p>لا توجد كلمات مفتاحية.</p>}</fieldset>
      <div className="m-actions"><button name="intent" value="draft">حفظ كمسودة</button>{can(identity,'content.publish')&&<button name="intent" value="publish">حفظ ونشر</button>}<Link href="/content">رجوع</Link></div>
    </form>}
    {!fresh&&<section className="m-card"><h2>إدارة الحالة</h2><form action={contentStatus} className="m-actions"><input type="hidden" name="id" value={id}/>{can(identity,'content.review')&&can(identity,'content.publish')&&<button name="intent" value="Published">اعتماد ونشر</button>}{can(identity,`content.manage.${kind}`)&&<button name="intent" value="Draft">إلغاء النشر</button>}{can(identity,'content.review')&&<button name="intent" value="Pending">قيد المراجعة</button>}{can(identity,'content.archive')&&<button name="intent" value="Archived">أرشفة</button>}</form>{role==='OWNER'&&<form className="m-form" action={contentStatus}><input type="hidden" name="id" value={id}/><input type="hidden" name="intent" value="trash"/><label>لن يحذف الملف أو البيانات نهائيًا. اكتب نعم للنقل إلى السلة<input name="confirm" required/></label><button>نقل إلى سلة المحذوفات</button></form>}</section>}
  </>;
}
