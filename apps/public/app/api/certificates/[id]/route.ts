import QRCode from 'qrcode';
import {readFile} from 'node:fs/promises';
import {createRequire} from 'node:module';
import {archive} from '../../../../lib/archive';
import {siteUrl} from '../../../../lib/site-url';
import {temporaryCourseAsset} from '../../../../lib/courses';
export const dynamic='force-dynamic';
export const runtime='nodejs';
type Element={type:'text'|'image'|'qr';x:number;y:number;w:number;h:number;text?:string;size?:number;color?:string;align?:string;font?:string;asset?:string};
const xml=(s:unknown)=>String(s??'').replace(/[<>&"']/g,c=>({'<':'&lt;','>':'&gt;','&':'&amp;','"':'&quot;',"'":'&apos;'}[c]!));
const color=(s:string)=>/^#[a-f0-9]{6}$/i.test(s)?s:'#172d45';
const req=createRequire(import.meta.url);
async function font(name:string,weight:string){try{const path=req.resolve('@fontsource/'+name+'/files/'+name+'-arabic-'+weight+'-normal.woff2');return 'data:font/woff2;base64,'+(await readFile(path)).toString('base64');}catch{return '';}}
export async function GET(request:Request,{params}:{params:Promise<{id:string}>}){
 const {id}=await params;if(!/^[a-f0-9-]{36}$/i.test(id))return new Response('Not found',{status:404});
 const c=await archive(),{data:{user}}=await c.auth.getUser();if(!user)return new Response('Unauthorized',{status:401});
 const r=await c.from('course_certificates').select('*').eq('id',id).eq('user_id',user.id).eq('status','issued').maybeSingle();if(!r.data||r.error)return new Response('Not found',{status:404});
 const cert=r.data,d=cert.template_snapshot;if(!d||!Array.isArray(d.elements))return new Response('No custom design',{status:404});
 const {width:w,height:h}=d;const vals:Record<string,string>={student:cert.student_name,course:cert.course_title,date:new Date(cert.issued_at).toLocaleDateString('ar-EG',{timeZone:'Africa/Cairo'}),number:String(cert.certificate_number),signature:cert.approved_signature,grade:String(cert.certificate_context?.grade??''),percent:String(cert.certificate_context?.percent??'')};
 const qr=await QRCode.toDataURL(siteUrl('/verify-certificate/'+cert.verification_code).href,{width:280,margin:1});
 const out:string[]=[];let imageBytes=0;
 for(const e of d.elements as Element[]){const x=e.x*w/100,y=e.y*h/100,ew=e.w*w/100,eh=e.h*h/100;
  if(e.type==='text'){const message=(e.text??'').replace(/\{\{([a-z]+)\}\}/g,(_,k)=>vals[k]??'');const anchor=e.align==='start'?'end':e.align==='end'?'start':'middle',tx=e.align==='start'?x+ew:e.align==='end'?x:x+ew/2;out.push('<text x="'+tx+'" y="'+(y+eh/2)+'" dominant-baseline="central" text-anchor="'+anchor+'" style="direction:rtl;unicode-bidi:plaintext" font-family="'+(e.font==='sans'?'Plex':'Naskh')+',serif" font-size="'+Number(e.size??30)+'" fill="'+color(e.color??'')+'">'+xml(message)+'</text>');}
  else if(e.type==='qr')out.push('<image x="'+x+'" y="'+y+'" width="'+ew+'" height="'+eh+'" href="'+qr+'" preserveAspectRatio="xMidYMid meet"/>');
  else if(e.type==='image'&&e.asset){const asset=await c.rpc('certificate_design_asset',{p_cert:id,p_asset:e.asset}).maybeSingle();if(asset.data){const m=asset.data as {provider:string;bucket:string;object_path:string;mime_type:string},url=await temporaryCourseAsset(c,m,60);if(url){try{const response=await fetch(url,{cache:'no-store',signal:AbortSignal.timeout(10000),redirect:'error'});const size=Number(response.headers.get('content-length'));if(response.ok&&size>0&&size<=2000000&&imageBytes+size<=8000000){const b=Buffer.from(await response.arrayBuffer());imageBytes+=b.length;out.push('<image x="'+x+'" y="'+y+'" width="'+ew+'" height="'+eh+'" href="data:'+xml(m.mime_type)+';base64,'+b.toString('base64')+'" preserveAspectRatio="xMidYMid meet"/>');}}catch{}}}}
 }
 const [naskh,plex]=await Promise.all([font('noto-naskh-arabic','400'),font('ibm-plex-sans-arabic','400')]);
 const svg='<svg xmlns="http://www.w3.org/2000/svg" width="'+w+'" height="'+h+'" viewBox="0 0 '+w+' '+h+'"><defs><style>@font-face{font-family:Naskh;src:url('+naskh+')}@font-face{font-family:Plex;src:url('+plex+')}</style></defs><rect width="100%" height="100%" fill="'+color(d.background)+'"/><rect x="12" y="12" width="'+(w-24)+'" height="'+(h-24)+'" rx="8" stroke="'+color(d.border)+'" stroke-width="4" fill="none"/><rect x="20" y="20" width="'+(w-40)+'" height="'+(h-40)+'" stroke="'+color(d.border)+'" fill="none"/>'+out.join('')+'</svg>';
 return new Response(svg,{headers:{'Content-Type':'image/svg+xml; charset=utf-8','Cache-Control':'private, no-store','Content-Security-Policy':"default-src 'none'; style-src 'unsafe-inline'; img-src data:; font-src data:; sandbox",'X-Content-Type-Options':'nosniff','Content-Disposition':new URL(request.url).searchParams.has('download')?'attachment; filename="certificate-'+cert.certificate_number+'.svg"':'inline'}});
}
