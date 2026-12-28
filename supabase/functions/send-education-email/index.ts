import {createClient} from 'npm:@supabase/supabase-js@2.120.0';
const reply=(v:Record<string,unknown>,status=200)=>Response.json(v,{status,headers:{'cache-control':'no-store'}});
Deno.serve(async(req)=>{
 if(req.method!=='POST')return reply({error:'method'},405);
 const url=Deno.env.get('SUPABASE_URL'),service=Deno.env.get('SUPABASE_SERVICE_ROLE_KEY'),key=Deno.env.get('RESEND_API_KEY'),from=Deno.env.get('ATHARI_NOTIFICATION_EMAIL_FROM');
 if(!url||!service||req.headers.get('authorization')!=='Bearer '+service)return reply({error:'unauthorized'},401);
 if(!key||!from)return reply({error:'email_provider_not_configured'},503);
 const db=createClient(url,service,{auth:{persistSession:false,autoRefreshToken:false}});
 const r=await db.rpc('claim_education_emails',{p_limit:20});if(r.error)return reply({error:'queue'},502);
 let sent=0,failed=0,skipped=0;
 for(const job of r.data??[]){
  try{
   const {data,error}=await db.auth.admin.getUserById(job.user_id);
   if(error||!data.user?.email||!data.user.email_confirmed_at){await db.from('education_email_outbox').update({status:'skipped',last_error:'No verified email'}).eq('notification_id',job.notification_id);skipped++;continue;}
   // Never put sensitive private replies or grades in email; link to the protected account instead.
   const res=await fetch('https://api.resend.com/emails',{method:'POST',headers:{Authorization:'Bearer '+key,'Content-Type':'application/json','Idempotency-Key':'athari/'+job.notification_id},body:JSON.stringify({from,to:[data.user.email],subject:String(job.title).slice(0,150),text:'يوجد تحديث مهم في حسابك العلمي. يمكنك متابعة التفاصيل بعد تسجيل الدخول: https://imam-alathri.cc/account'}) ,signal:AbortSignal.timeout(15000)});
   if(!res.ok)throw Error('provider_rejected');
   const saved=await db.from('education_email_outbox').update({status:'sent',sent_at:new Date().toISOString(),last_error:''}).eq('notification_id',job.notification_id);if(saved.error)throw Error('queue_update');sent++;
  }catch{const old=await db.from('education_email_outbox').select('attempts').eq('notification_id',job.notification_id).maybeSingle();await db.from('education_email_outbox').update({status:Number(old.data?.attempts??3)>=3?'failed':'pending',last_error:'Delivery retry required'}).eq('notification_id',job.notification_id);failed++;}
 }
 return reply({sent,failed,skipped});
});
