import {createClient} from 'npm:@supabase/supabase-js@2.120.0';
const json=(v:Record<string,unknown>,status=200)=>Response.json(v,{status,headers:{'cache-control':'no-store','x-content-type-options':'nosniff'}});
Deno.serve(async(req)=>{
 if(req.method!=='POST')return json({error:'method'},405);
 const jwt=(req.headers.get('authorization')??'').replace(/^Bearer /,'');
 const url=Deno.env.get('SUPABASE_URL'),anon=Deno.env.get('SUPABASE_ANON_KEY'),service=Deno.env.get('SUPABASE_SERVICE_ROLE_KEY');
 if(!url||!anon||!service||!jwt)return json({error:'unauthorized'},401);
 const caller=createClient(url,anon,{global:{headers:{Authorization:'Bearer '+jwt}},auth:{persistSession:false,autoRefreshToken:false}});
 const {data:{user},error}=await caller.auth.getUser(jwt);
 if(error||!user)return json({error:'unauthorized'},401);
 try{const claims=JSON.parse(atob(jwt.split('.')[1].replace(/-/g,'+').replace(/_/g,'/').padEnd(Math.ceil(jwt.split('.')[1].length/4)*4,'=')));if(claims.sub!==user.id||claims.aal!=='aal2'||claims.exp<=Date.now()/1000)return json({error:'mfa'},403);}catch{return json({error:'mfa'},403);}
 const perms=await caller.rpc('admin_my_permissions');if(perms.error||!Array.isArray(perms.data)||!perms.data.some(x=>x==='*'||x==='users.manage'))return json({error:'permission'},403);
 const raw=await req.text();if(raw.length>1500)return json({error:'size'},413);let data:Record<string,unknown>;try{data=JSON.parse(raw);}catch{return json({error:'invalid'},400);}
 const member=typeof data.user_id==='string'?data.user_id:'';if(!/^[a-f0-9-]{36}$/i.test(member)||member===user.id||typeof data.suspended!=='boolean')return json({error:'fields'},400);
 const admin=createClient(url,service,{auth:{persistSession:false,autoRefreshToken:false}});
 const [p,role,auth]=await Promise.all([admin.from('profiles').select('account_suspended').eq('id',member).maybeSingle(),admin.from('user_roles').select('user_id').eq('user_id',member).maybeSingle(),admin.auth.admin.getUserById(member)]);
 if(p.error||role.error||auth.error||!auth.data.user||!p.data||role.data)return json({error:'protected_account'},403);
 const old=p.data.account_suspended===true;
 const change=await caller.rpc('admin_set_member_status',{p_user:member,p_suspended:data.suspended});if(change.error)return json({error:'database'},409);
 const result=await admin.auth.admin.updateUserById(member,{ban_duration:data.suspended?'876000h':'none'});
 if(result.error){const revert=await caller.rpc('admin_set_member_status',{p_user:member,p_suspended:old});return json({error:'auth_update',rollback:!revert.error},502);}
 return json({ok:true});
});
