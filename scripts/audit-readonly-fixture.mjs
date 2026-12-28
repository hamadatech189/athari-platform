// Isolated local QA server; never use as a real Supabase backend or deploy it.
import http from 'node:http';
const allowedRpc=new Set(['archive_search','fatwa_search','archive_card_art','archive_asset','archive_playback','active_announcements','archive_detail_lookup']);
const settings={site_identity:{maintenance:false},homepage_sections:['books','audio','video','fatwas','series','clips','transcripts','articles'],registration_settings:{enabled:true,allow_social:true}};
http.createServer((req,res)=>{
 const url=new URL(req.url,'http://127.0.0.1:55321');
 const route=url.pathname;
 res.setHeader('Content-Type','application/json');res.setHeader('Content-Range','*/0');res.setHeader('Access-Control-Allow-Origin','*');
 const send=(status,v)=>{res.statusCode=status;res.end(JSON.stringify(v));};
 if(route.startsWith('/auth/'))return send(401,{message:'No test session',code:'session_not_found'});
 if(route==='/rest/v1/site_settings'&&req.method==='GET'){
   const key=(url.searchParams.get('key')??'').replace(/^eq\./,'');
   const value=settings[key];
   if(req.headers.accept?.includes('vnd.pgrst.object'))return value?send(200,{value}):send(406,{code:'PGRST116',message:'No rows',details:'0 rows'});
   return send(200,value?[{value}]:[]);
 }
 if(route.startsWith('/rest/v1/rpc/')&&req.method==='POST'){
   const name=route.split('/').at(-1);
   if(allowedRpc.has(name))return send(200,[]);
 }
 if(route.startsWith('/rest/v1/')&&['GET','HEAD'].includes(req.method))return send(200,[]);
 return send(403,{message:'Read-only local fixture'});
}).listen(55321,'127.0.0.1');
