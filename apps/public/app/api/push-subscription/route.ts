import {supabase} from '../../../lib/supabase';
const headers={'Cache-Control':'private, no-store','X-Content-Type-Options':'nosniff'};
const sameOrigin=(r:Request)=>r.headers.get('origin')===new URL(r.url).origin;
function validSubscription(v: unknown): v is {endpoint: string; keys: {p256dh: string; auth: string}}{
    if (!v || typeof v !== 'object' || !('endpoint' in v) || !('keys' in v) || !v.keys || typeof v.keys !== 'object' || !('p256dh' in v.keys) || !('auth' in v.keys)) return false;
 if(!v||typeof v.endpoint!=='string'||v.endpoint.length>3000||!v.keys||typeof v.keys.p256dh!=='string'||v.keys.p256dh.length>500||typeof v.keys.auth!=='string'||v.keys.auth.length>500)return false;
 try{const u=new URL(v.endpoint);const host=u.hostname.toLowerCase();const allowed=host==='fcm.googleapis.com'||host.endsWith('.push.services.mozilla.com')||host.endsWith('.notify.windows.com')||host.endsWith('.push.apple.com');return u.protocol==='https:'&&allowed&&!u.username&&!u.password&&!u.port;}catch{return false;}
}
export async function GET(){
 const client=await supabase();const {data:{user},error}=await client.auth.getUser();
 if(error||!user)return Response.json({error:'يلزم تسجيل الدخول'},{status:401,headers});
 const {data,error:dbError}=await client.from('push_subscriptions').select('id,endpoint').eq('user_id',user.id);
 if(dbError)return Response.json({error:'تعذر قراءة حالة الإشعارات'},{status:503,headers});
 return Response.json({subscriptions:data??[]},{headers});
}
export async function POST(request:Request){
 if(!sameOrigin(request))return Response.json({error:'طلب غير مسموح'},{status:403,headers});
 const raw=await request.text();if(raw.length>8000)return Response.json({error:'الطلب أكبر من المسموح'},{status:413,headers});
 let body:unknown;try{body=JSON.parse(raw)}catch{return Response.json({error:'بيانات غير صالحة'},{status:400,headers});}
 if(!validSubscription(body))return Response.json({error:'بيانات الاشتراك غير صالحة'},{status:400,headers});
 const client=await supabase();const {data:{user},error}=await client.auth.getUser();
 if(error||!user)return Response.json({error:'يلزم تسجيل الدخول'},{status:401,headers});
 const {error:saveError}=await client.from('push_subscriptions').upsert({user_id:user.id,endpoint:body.endpoint,p256dh:body.keys.p256dh,auth_secret:body.keys.auth,user_agent:request.headers.get('user-agent')?.slice(0,500)??null,last_seen_at:new Date().toISOString()},{onConflict:'user_id,endpoint'});
 if(saveError)return Response.json({error:'تعذر حفظ الاشتراك'},{status:403,headers});
 return Response.json({saved:true},{headers});
}
export async function DELETE(request:Request){
 if(!sameOrigin(request))return Response.json({error:'طلب غير مسموح'},{status:403,headers});
 const body=await request.json().catch(()=>null);if(!body||typeof body.endpoint!=='string'||!validSubscription({endpoint:body.endpoint,keys:{p256dh:'x',auth:'x'}}))return Response.json({error:'بيانات غير صالحة'},{status:400,headers});
 const client=await supabase();const {data:{user},error}=await client.auth.getUser();
 if(error||!user)return Response.json({error:'يلزم تسجيل الدخول'},{status:401,headers});
 const {error:dbError}=await client.from('push_subscriptions').delete().eq('user_id',user.id).eq('endpoint',body.endpoint);
 if(dbError)return Response.json({error:'تعذر إلغاء الاشتراك'},{status:403,headers});
 return Response.json({removed:true},{headers});
}
