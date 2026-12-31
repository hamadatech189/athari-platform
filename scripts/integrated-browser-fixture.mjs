// Isolated, explicitly opt-in browser acceptance fixture. No real services,
// accounts, email delivery or storage. Never use these keys in deployment.
import http from 'node:http';
import {createHmac} from 'node:crypto';
if(process.env.ATHARI_TEST_AUTH!=='1')throw Error('Set ATHARI_TEST_AUTH=1 for local tests');
const pwd='FixtureOnly2026!';
const uid=n=>'00000000-0000-4000-8000-'+String(n).padStart(12,'0');
const users=new Map([
 ['owner@example.test',{id:uid(1),name:'مالك الاختبار',owner:true,aal:'aal2'}],
 ['alice@example.test',{id:uid(2),name:'طالب الاختبار الأول',owner:false,aal:'aal1'}],
 ['bob@example.test',{id:uid(3),name:'طالب الاختبار الثاني',owner:false,aal:'aal1'}]
]);
const byId=id=>[...users.entries()].find(([,u])=>u.id===id);
const today='2026-12-31T00:00:00Z';
const shape=(email,u)=>({id:u.id,aud:'authenticated',role:'authenticated',email,email_confirmed_at:today,confirmed_at:today,created_at:today,updated_at:today,app_metadata:{provider:'email',providers:['email']},user_metadata:{display_name:u.name},identities:[]});
const profile=u=>({id:u.id,display_name:u.name,first_name:'طالب',middle_name:'اختبار',last_name:'محلي',phone:'+201000000000',country_code:'EG',country_name:'مصر',administrative_area:'قنا',locality:'قنا',birth_date:'2000-01-01',gender:'male',privacy_required:false,privacy_accepted_at:today,account_suspended:false,created_at:today});
const hash=s=>createHmac('sha256','fixture-not-real-secret').update(s).digest('base64url');
function token(email,u){
 const now=Math.floor(Date.now()/1000);
 const header=Buffer.from(JSON.stringify({alg:'HS256',typ:'JWT'})).toString('base64url');
 const claims=Buffer.from(JSON.stringify({sub:u.id,email,aud:'authenticated',role:'authenticated',aal:u.aal,iat:now,exp:now+3600,session_id:uid(99),iss:'http://127.0.0.1:55321/auth/v1'})).toString('base64url');
 const data=header+'.'+claims;
 return {access_token:data+'.'+hash(data),token_type:'bearer',expires_in:3600,expires_at:now+3600,refresh_token:'fixture-refresh-'+u.id,user:shape(email,u)};
}
const identify=req=>{try{const raw=(req.headers.authorization??'').replace(/^Bearer /,'');const [h,p,s]=raw.split('.');if(s!==hash(h+'.'+p))return null;const c=JSON.parse(Buffer.from(p,'base64url'));return byId(c.sub)??null;}catch{return null;}};
const settings={site_identity:{maintenance:false},homepage_sections:['books','audio','video','fatwas','series','clips','transcripts','articles'],registration_settings:{enabled:true,allow_social:false}};
// Deliberately fictitious content, not actual scholarly material.
const demoKinds=['book','audio','video','transcript','article','clip','fatwa'];
const demoTitles=['كتاب اختباري للعرض البصري','درس صوتي اختباري','درس مرئي اختباري','تفريغ نصي اختباري','فائدة كتابية اختبارية','مقطع مرئي اختباري','سؤال اختباري لفحص الصفحة'];
const entries=demoKinds.map((kind,i)=>({id:uid(110+i),kind,title:demoTitles[i],slug:'fixture-'+kind,summary:'نص اختبار واجهة المستخدم، ولا يمثّل مادة علمية معتمدة.',description:'هذا نص اصطناعي للتحقق من عرض المحتوى واتجاه القراءة والتجاوب على مختلف أحجام الشاشات.',speaker:'حساب تجريبي',category_id:uid(130),cover_id:null,allow_download:false,published_at:today,updated_at:today,created_at:today,created_by:uid(1),status:'Published',deleted_at:null,comments_enabled:false,is_featured:false}));
const demoCat={id:uid(130),name:'تصنيف اختباري',slug:'fixture-category',parent_id:null,cover_id:null};
const selectEntries=(params)=>entries.filter(e=>{
 const wanted=(name)=>params.get(name)?.replace(/^eq\./,'');
 return (!wanted('kind')||wanted('kind')===e.kind||params.get('kind')?.startsWith('in.'))&&(!wanted('id')||wanted('id')===e.id||params.get('id')?.startsWith('in.'))&&(!wanted('status')||wanted('status')===e.status);
});
const announcements=[
 {id:uid(60),title:'إعلان اختباري من إدارة المنصة',body:'هذا نص اختباري طويل للتحقق من الشريط المتحرك وإمكانية الإيقاف والتنقل.',target_url:'/books',background_color:'#173763',text_color:'#fffaf0',is_active:true,display_order:0,starts_at:null,ends_at:null},
 {id:uid(61),title:'رسالة اختبارية ثانية',body:'تجربة إعلان آخر',target_url:'/lessons',background_color:'#274053',text_color:'#fffaf0',is_active:true,display_order:1,starts_at:null,ends_at:null}
];
const read=async req=>{let body='';for await(const x of req){body+=x;if(body.length>100000)throw Error('Fixture input too large');}try{return JSON.parse(body||'{}')}catch{return {}}};
const people=[...users.entries()].map(([email,u])=>({id:u.id,email,display_name:u.name,role_name:u.owner?'مالك المنصة':null,role_slug:u.owner?'owner':null,role_id:null,active:u.owner?true:null,account_suspended:false,confirmed:true,last_sign_in_at:today,created_at:today}));
http.createServer(async(req,res)=>{
 const url=new URL(req.url,'http://127.0.0.1:55321'), route=url.pathname,method=req.method;
 const actor=identify(req),u=actor?.[1],isOwner=Boolean(u?.owner);
 res.setHeader('Content-Type','application/json');res.setHeader('Content-Range','*/0');res.setHeader('Access-Control-Allow-Origin','*');
 const send=(status,v)=>{res.statusCode=status;res.end(status===204?'':JSON.stringify(v));};
 const result=v=>{const obj=req.headers.accept?.includes('vnd.pgrst.object');if(obj)return v==null?send(406,{code:'PGRST116',message:'No rows',details:'0 rows'}):send(200,v);return send(200,v==null?[]:[v]);};
 try{
 if(route==='/auth/v1/token'&&method==='POST'){const b=await read(req),member=users.get(b.email);return member&&b.password===pwd?send(200,token(b.email,member)):send(400,{code:'invalid_credentials',msg:'Invalid credentials'});}
 if(route==='/auth/v1/user')return actor?send(200,shape(...actor)):send(401,{code:'session_not_found',msg:'No test session'});
 if(route==='/auth/v1/recover'&&method==='POST'){const b=await read(req);if(typeof b.email!=='string'||!b.email.endsWith('@example.test'))return send(400,{msg:'Fixture only'});return send(200,{});}
 if(route==='/auth/v1/logout')return send(204,null);
 if(route==='/auth/v1/signup'&&method==='POST'){const b=await read(req);if(typeof b.email!=='string'||!b.email.endsWith('@example.test'))return send(400,{msg:'Fixture only'});return send(200,shape(b.email,{id:uid(9),name:'تسجيل اختباري'}));}
 if(route.startsWith('/auth/'))return send(401,{code:'session_not_found',msg:'No test session'});
 if(route==='/rest/v1/site_settings'&&method==='GET')return result(settings[(url.searchParams.get('key')??'').replace(/^eq\./,'')]?{value:settings[(url.searchParams.get('key')??'').replace(/^eq\./,'')]}:null);
 if(route==='/rest/v1/profiles'&&method==='GET'){
  const target=(url.searchParams.get('id')??'').replace(/^eq\./,'');
  return result(u&&(target===u.id||isOwner)&&target?profile(byId(target)?.[1]??u):null);
 }
 if(route==='/rest/v1/user_roles'&&method==='GET')return result(isOwner?{role:'OWNER',active:true,role_id:null}:null);
 if(route==='/rest/v1/admin_staff_accounts'&&method==='GET')return result(null);
 if(route.startsWith('/rest/v1/rpc/')&&method==='POST'){
  const name=route.split('/').at(-1),b=await read(req);
  if(name==='admin_my_permissions')return send(200,isOwner?['*']:[]);
  if(name==='admin_user_directory')return isOwner?send(200,people.filter(p=>!b.p_user||p.id===b.p_user).filter(p=>!b.p_query||p.email.includes(b.p_query)||p.display_name.includes(b.p_query)).slice(0,41)):send(403,{code:'42501',message:'Access denied'});
  if(name==='admin_roles_catalog')return isOwner?send(200,[{id:uid(12),slug:'moderator',name:'مشرف',active:true,assignable:true,permissions:['content.review']} ]):send(403,{code:'42501'});
  if(name==='archive_search'||name==='fatwa_search'||name==='fatwa_popular_search'){const kind=name==='archive_search'?b.section:'fatwa';return send(200,entries.filter(e=>!kind||e.kind===kind));}
  if(name==='archive_detail_lookup'){const item=entries.find(e=>e.kind===b.p_kind&&(b.p_key===e.slug||b.p_key==='~'+e.id||b.p_key===e.id));return result(item??null);}
  if(name==='active_announcements')return send(200,announcements.filter(a=>a.is_active).sort((a,b)=>a.display_order-b.display_order));
  if(name==='record_engagement'||name==='record_member_login')return send(200,null);
  if(name==='admin_unread_notifications')return send(200,0);
  if(isOwner&&['admin_education_overview','admin_education_summary','admin_platform_summary'].includes(name))return send(200,{});
  return send(200,[]);
 }
 if(route==='/rest/v1/content_items'&&['GET','HEAD'].includes(method)){const rows=selectEntries(url.searchParams);res.setHeader('Content-Range',rows.length?`0-${rows.length-1}/${rows.length}`:'*/0');return req.headers.accept?.includes('vnd.pgrst.object')?result(rows[0]??null):send(200,rows);}
 if(route==='/rest/v1/categories'&&method==='GET')return result(demoCat);
 const kindTable={books:'book',audio_lessons:'audio',video_lessons:'video',transcripts:'transcript',articles:'article',daawa_clips:'clip',fatwas:'fatwa'};
 const detailKind=kindTable[route.split('/').at(-1)];
 if(detailKind&&method==='GET'){
  const item=entries.find(e=>e.kind===detailKind);return result({content_id:item.id,author:'مؤلف اختباري',source:'بيانات اختبار محلية فقط',question:'سؤال اختبار العرض، وليس سؤالًا شرعيًا حقيقيًا.',answer:'نص تجريبي لا يمثّل فتوى أو حكمًا شرعيًا. الغرض منه اختبار التصميم والقراءة فقط.',body:'نص عرض تجريبي للنماذج والقراءة.',page_count:12,asset_id:null,attachment_id:null,responder_name:'حساب اختباري',is_pinned:false});
 }
 if(route==='/rest/v1/announcements'){
  if(!isOwner)return send(403,{code:'42501'});
  if(method==='GET')return send(200,announcements);
  if(method==='POST'){const b=await read(req);announcements.push({...b,id:uid(80+announcements.length)});return send(201,[]);}
  if(method==='PATCH'){const b=await read(req);const id=(url.searchParams.get('id')??'').replace(/^eq\./,'');const row=announcements.find(a=>a.id===id);if(row)Object.assign(row,b);return send(200,[]);}
 }
 if(route.startsWith('/rest/v1/')&&['GET','HEAD'].includes(method))return send(200,[]);
 return send(403,{message:'Fixture refuses writes'});
 }catch{return send(500,{message:'Fixture failure'});}
}).listen(55321,'127.0.0.1');
