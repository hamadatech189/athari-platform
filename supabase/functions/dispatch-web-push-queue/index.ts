import {createClient} from 'npm:@supabase/supabase-js@2.120.0';
import webpush from 'npm:web-push@3.6.7';

const json=(body:unknown,status=200)=>Response.json(body,{status,headers:{'Cache-Control':'no-store'}});
Deno.serve(async req=>{
 if(req.method!=='POST')return json({error:'Method not allowed'},405);
 const expected=Deno.env.get('PUSH_QUEUE_CRON_SECRET');
 const supplied=req.headers.get('x-cron-secret');
 if(!expected||!supplied||supplied.length!==expected.length||supplied!==expected)return json({error:'Unauthorized'},401);

 const url=Deno.env.get('SUPABASE_URL'),serviceKey=Deno.env.get('SUPABASE_SERVICE_ROLE_KEY');
 const publicKey=Deno.env.get('VAPID_PUBLIC_KEY'),privateKey=Deno.env.get('VAPID_PRIVATE_KEY'),subject=Deno.env.get('VAPID_SUBJECT');
 if(!url||!serviceKey||!publicKey||!privateKey||!subject)return json({error:'Push queue is not configured'},503);
 const db=createClient(url,serviceKey,{auth:{persistSession:false,autoRefreshToken:false}});
 webpush.setVapidDetails(subject,publicKey,privateKey);

 // Claim a small batch atomically. The SQL function uses SKIP LOCKED so overlapping
 // scheduler invocations do not intentionally claim the same pending rows.
 const {data:jobs,error:claimError}=await db.rpc('claim_push_delivery_jobs',{p_limit:50});
 if(claimError)return json({error:'Could not claim push jobs'},503);
 let sent=0,expired=0,failed=0,skipped=0;
 for(const job of jobs??[]){
  const {data:notification,error:nError}=await db.from('user_notifications')
   .select('id,title,body,href,user_id').eq('id',job.notification_id).maybeSingle();
  if(nError||!notification){await db.rpc('finish_push_delivery_job',{p_job:job.id,p_status:'failed',p_error:'Notification unavailable'});failed++;continue;}
  const {data:subs,error:sError}=await db.from('push_subscriptions')
   .select('id,endpoint,p256dh,auth_secret').eq('user_id',notification.user_id).limit(50);
  if(sError){await db.rpc('retry_push_delivery_job',{p_job:job.id,p_error:'Subscription lookup failed'});failed++;continue;}
  if(!subs?.length){await db.rpc('finish_push_delivery_job',{p_job:job.id,p_status:'sent',p_error:null});skipped++;continue;}
  let ok=0,dead=0,bad=0;
  const payload=JSON.stringify({title:notification.title,body:notification.body,url:notification.href});
  for(let offset=0;offset<subs.length;offset+=20){
   const batch=subs.slice(offset,offset+20);
   const results=await Promise.all(batch.map(async sub=>{
    try{await webpush.sendNotification({endpoint:sub.endpoint,keys:{p256dh:sub.p256dh,auth:sub.auth_secret}},payload);return 'sent';}
    catch(e){
     const code=(e as {statusCode?:number})?.statusCode;
     if(code===404||code===410){await db.from('push_subscriptions').delete().eq('id',sub.id);return 'expired';}
     return 'failed';
    }
   }));
   for(const result of results){if(result==='sent')ok++;else if(result==='expired')dead++;else bad++;}
  }
  if(bad>0&&ok===0){
   await db.rpc('retry_push_delivery_job',{p_job:job.id,p_error:`Provider failures: ${bad}`});failed++;
  }else{
   await db.rpc('finish_push_delivery_job',{p_job:job.id,p_status:'sent',p_error:bad?`Partial failures: ${bad}`:null});
   sent+=ok;expired+=dead;failed+=bad;
  }
 }
 return json({jobs:jobs?.length??0,sent,expired,failed,skipped});
});
