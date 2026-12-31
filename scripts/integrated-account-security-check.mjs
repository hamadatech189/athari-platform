import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {pathToFileURL} from 'node:url';
const mod=process.env.ATHARI_PGLITE_MODULE;
if(!mod)throw Error('Set ATHARI_PGLITE_MODULE to an isolated PGlite installation');
const {PGlite}=await import(pathToFileURL(mod).href);
const db=new PGlite();
const id=n=>'00000000-0000-4000-8000-'+String(n).padStart(12,'0');
const owner=id(1),pending=id(2),staff=id(3),alice=id(4),bob=id(5),suspended=id(6),unconfirmed=id(7),roleId=id(10);
await db.exec(`
create role anon;create role authenticated;create role service_role;
create schema auth;create schema athari_private;
create function auth.uid() returns uuid language sql stable as $$select nullif(current_setting('request.jwt.claim.sub',true),'')::uuid$$;
create function auth.jwt() returns jsonb language sql stable as $$select coalesce(nullif(current_setting('request.jwt.claims',true),'')::jsonb,'{}'::jsonb)$$;
create type public.admin_role as enum('OWNER','PUBLISHER');
create table auth.users(id uuid primary key,email text,email_confirmed_at timestamptz,banned_until timestamptz,last_sign_in_at timestamptz,created_at timestamptz default now());
create table public.profiles(id uuid primary key,display_name text,account_suspended boolean not null default false);
create table public.admin_roles(id uuid primary key,slug text,name text,active boolean,assignable boolean);
create table public.user_roles(user_id uuid primary key references public.profiles(id),role public.admin_role,role_id uuid,active boolean);
create table public.admin_staff_accounts(user_id uuid primary key,must_change_password boolean);
create table public.admin_permissions(permission_key text primary key);
create table public.admin_role_permissions(role_id uuid,permission_key text);
create table public.admin_user_permission_overrides(user_id uuid,permission_key text,enabled boolean,primary key(user_id,permission_key));
create table public.audit_logs(user_id uuid,action text);
create function public.audit_role() returns trigger language plpgsql as $$begin insert into public.audit_logs values(new.user_id,tg_op);return new;end$$;
create trigger role_audit after insert or update on public.user_roles for each row execute function public.audit_role();
create function athari_private.admin_role() returns public.admin_role language sql stable security definer set search_path='' as $$select null::public.admin_role$$;
create function athari_private.is_owner() returns boolean language sql stable security definer set search_path='' as $$select coalesce(athari_private.admin_role()='OWNER',false)$$;
create function athari_private.is_admin() returns boolean language sql stable security definer set search_path='' as $$select athari_private.admin_role() is not null$$;
create function athari_private.admin_has_permission(text) returns boolean language sql stable security definer set search_path='' as $$select false$$;
alter table public.profiles enable row level security;
create policy own_profile on public.profiles for select to authenticated using(id=(select auth.uid()));
grant usage on schema auth,athari_private to authenticated,anon;
grant select on public.profiles to authenticated;
`);
for(const [n,name] of [[1,'Owner'],[2,'Pending'],[3,'Staff'],[4,'Alice'],[5,'Bob'],[6,'Suspended'],[7,'Unconfirmed']]){
 await db.query('insert into auth.users(id,email,email_confirmed_at,created_at) values($1,$2,case when $3 then now() else null end,now()+$4::int*interval \'1 second\')',[id(n),name.toLowerCase()+'@example.test',n!==7,n]);
 await db.query('insert into profiles values($1,$2,$3)',[id(n),name,n===6]);
}
await db.query("insert into admin_roles values($1,'moderator','Moderator',true,true)",[roleId]);
await db.exec("insert into admin_permissions values('users.view'),('content.review'),('admins.manage'),('roles.manage'),('operations.manage'),('settings.manage')");
for(const perm of ['users.view','content.review','admins.manage'])await db.query('insert into admin_role_permissions values($1,$2)',[roleId,perm]);
await db.query("insert into user_roles values($1,'OWNER',null,true),($2,'PUBLISHER',$4,true),($3,'PUBLISHER',$4,true)",[owner,pending,staff,roleId]);
await db.query('insert into admin_staff_accounts values($1,true)',[pending]);
await db.exec(readFileSync('supabase/maintenance/20261231_integrated_account_security.sql','utf8'));
let passed=0;
async function as(user,aal,fn){
 await db.exec('reset role');
 await db.query("select set_config('request.jwt.claim.sub',$1,false),set_config('request.jwt.claims',$2,false)",[user||'',JSON.stringify({aal})]);
 await db.exec('set role '+(user?'authenticated':'anon'));
 try{await fn();passed++;}finally{await db.exec('reset role');}
}
async function reject(sql,args=[]){await assert.rejects(db.query(sql,args));}
async function perms(){return (await db.query('select public.admin_my_permissions() as p')).rows[0].p;}
await as(null,'aal1',async()=>{await reject('select * from public.admin_user_directory()');});
await as(alice,'aal1',async()=>{assert.deepEqual(await perms(),[]);assert.equal((await db.query('select * from profiles where id=$1',[bob])).rows.length,0);await reject('select * from public.admin_user_directory()');});
await as(bob,'aal1',async()=>{assert.equal((await db.query('select * from profiles where id=$1',[alice])).rows.length,0);await reject('select public.admin_assign_role($1,$2,true)',[alice,roleId]);});
await as(staff,'aal1',async()=>{assert.deepEqual(await perms(),[]);await reject('select * from public.admin_user_directory()');});
await as(pending,'aal2',async()=>{assert.deepEqual(await perms(),[]);await reject('select * from public.admin_user_directory()');});
await as(staff,'aal2',async()=>{assert.deepEqual(await perms(),['content.review','users.view']);await reject('select public.admin_assign_role($1,$2,true)',[alice,roleId]);assert.equal((await db.query("select * from public.admin_user_directory('Alice',1,40,null)")).rows.length,1);});
await as(owner,'aal1',async()=>{assert.deepEqual(await perms(),[]);await reject('select * from public.admin_user_directory()');});
await as(owner,'aal2',async()=>{
 assert.deepEqual(await perms(),['*']);
 const first=(await db.query("select * from public.admin_user_directory('',1,2,null)")).rows;
 const second=(await db.query("select * from public.admin_user_directory('',2,2,null)")).rows;
 assert.equal(first.length,3);assert.equal(second.length,3);assert.notEqual(first[0].id,second[0].id);
 assert.equal((await db.query("select * from public.admin_user_directory('',1,40,$1)",[alice])).rows[0].id,alice);
 await reject('select public.admin_assign_role($1,$2,true)',[owner,roleId]);
 await reject('select public.admin_assign_role($1,$2,true)',[suspended,roleId]);
 await reject('select public.admin_assign_role($1,$2,true)',[unconfirmed,roleId]);
 await db.query('select public.admin_assign_role($1,$2,true)',[alice,roleId]);
});
await as(alice,'aal2',async()=>{assert.deepEqual(await perms(),['content.review','users.view']);});
await as(owner,'aal2',async()=>{await db.query('select public.admin_assign_role($1,$2,false)',[alice,roleId]);});
await as(alice,'aal2',async()=>{assert.deepEqual(await perms(),[]);await reject('select * from public.admin_user_directory()');});
await db.query('update admin_staff_accounts set must_change_password=false where user_id=$1',[pending]);
await as(pending,'aal2',async()=>{assert.deepEqual(await perms(),['content.review','users.view']);});
assert.equal((await db.query('select count(*)::int as n from audit_logs where user_id=$1',[alice])).rows[0].n,2);
await db.exec(readFileSync('supabase/maintenance/20261231_integrated_account_security.sql','utf8'));
assert.equal((await db.query('select count(*)::int as n from profiles')).rows[0].n,7);
console.log('PASS:',passed,'isolated authorization/role/directory scenarios; audit writes and repeat-safe migration verified; no production connection.');
await db.close();
