import {createClient} from 'npm:@supabase/supabase-js@2.120.0';
import webpush from 'npm:web-push@3.6.7';
const siteOrigin=Deno.env.get('SITE_ORIGIN')??'';
const cors={'Access-Control-Allow-Origin':siteOrigin,'Access-Control-Allow-Headers':'authorization, x-client-info, apikey, content-type','Access-Control-Allow-Methods':'POST, OPTIONS','Vary':'Origin','Cache-Control':'no-store'};
Deno.serve(async req=>{
 const origin=req.headers.get('Origin');
 if(origin&&origin!==siteOrigin)return Response.json({error:'Origin not allowed'},{status:403,headers:cors});
 if(req.method==='OPTIONS')return new Response(null,{status:204,headers:cors});
 if(req.method!=='POST')return Response.json({error:'Method not allowed'},{status:405,headers:cors});
 const auth=req.headers.get('Authorization')??'';
 if(!auth.startsWith('Bearer '))return Response.json({error:'Unauthorized'},{status:401,headers:cors});
 const url=Deno.env.get('SUPABASE_URL')!,anon=Deno.env.get('SUPABASE_ANON_KEY')!;
 const client=createClient(url,anon,{global:{headers:{Authorization:auth}},auth:{persistSession:false,autoRefreshToken:false}});
 const {data:{user},error:userError}=await client.auth.getUser();
 if(userError||!user)return Response.json({error:'Unauthorized'},{status:401,headers:cors});
 const {data:allowed,error:permissionError}=await client.rpc('webpush_admin_authorized');
 if(permissionError||allowed!==true)return Response.json({error:'Forbidden'},{status:403,headers:cors});
 const raw=await req.text();
 if(raw.length>2048)return Response.json({error:'Payload too large'},{status:413,headers:cors});
 const input=(()=>{try{return JSON.parse(raw)}catch{return null}})();
 if(!input||typeof input.title!=='string'||input.title.trim().length<1||input.title.length>120||typeof input.body!=='string'||input.body.length>500||typeof input.href!=='string'||!input.href.startsWith('/')||input.href.startsWith('//'))return Response.json({error:'Invalid payload'},{status:400,headers:cors});
 const vapidPublic=Deno.env.get('VAPID_PUBLIC_KEY'),vapidPrivate=Deno.env.get('VAPID_PRIVATE_KEY'),subject=Deno.env.get('VAPID_SUBJECT');
 if(!vapidPublic||!vapidPrivate||!subject)return Response.json({error:'Push service not configured'},{status:503,headers:cors});
 webpush.setVapidDetails(subject,vapidPublic,vapidPrivate);
 const {data:subs,error:dbError}=await client.from('push_subscriptions').select('id,endpoint,p256dh,auth_secret').limit(5000);
 if(dbError)return Response.json({error:'Could not load subscriptions'},{status:503,headers:cors});
 let sent=0,expired=0,failed=0;
 const payload=JSON.stringify({title:input.title.trim(),body:input.body,url:input.href});
 const rows=subs??[];
 // Bound concurrent provider requests to avoid a large burst from one admin click.
 for(let offset=0;offset<rows.length;offset+=40){
  const batch=rows.slice(offset,offset+40);
  const outcomes=await Promise.all(batch.map(async sub=>{
   try{await webpush.sendNotification({endpoint:sub.endpoint,keys:{p256dh:sub.p256dh,auth:sub.auth_secret}},payload);return 'sent';}
   catch(e){
    const status=(e as {statusCode?:number})?.statusCode;
    if(status===404||status===410){
     const {error}=await client.from('push_subscriptions').delete().eq('id',sub.id);
     return error?'failed':'expired';
    }
    return 'failed';
   }
  }));
  for(const result of outcomes){if(result==='sent')sent++;else if(result==='expired')expired++;else failed++;}
 }
 return Response.json({sent,expired,failed},{headers:cors});
});
