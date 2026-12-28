import {readFileSync,existsSync} from 'node:fs';
import {spawnSync} from 'node:child_process';
import {resolve} from 'node:path';
import {fileURLToPath} from 'node:url';

const root=resolve(fileURLToPath(new URL('..',import.meta.url)));

export function parseEnv(source=''){
  const values={};
  for(const line of source.split(/\r?\n/)){
    const match=line.match(/^\s*(?:export\s+)?([A-Za-z_][A-Za-z0-9_]*)\s*=\s*(.*?)\s*$/);
    if(!match)continue;
    let value=match[2];
    if((value.startsWith('"')&&value.endsWith('"'))||(value.startsWith("'")&&value.endsWith("'")))value=value.slice(1,-1);
    values[match[1]]=value;
  }
  return values;
}

function readAppEnv(app){
  const path=resolve(root,`apps/${app}/.env.local`);
  return existsSync(path)?parseEnv(readFileSync(path,'utf8')):{};
}
function value(env,key){return process.env[key]??env[key]??'';}
function validOrigin(raw,httpsOnly=false){
  try{
    const url=new URL(raw);
    return (!httpsOnly||url.protocol==='https:')&&['https:','http:'].includes(url.protocol)&&!url.username&&!url.password&&url.pathname==='/'&&!url.search&&!url.hash;
  }catch{return false;}
}

export function validateReleaseEnvironment({publicEnv={},adminEnv={},processEnv=process.env,gitTracked=[]}={}){
  const errors=[];
  const warnings=[];
  const get=(env,key)=>processEnv[key]??env[key]??'';
  const publicRequired=['NEXT_PUBLIC_SUPABASE_URL','NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY','NEXT_PUBLIC_SITE_URL'];
  const adminRequired=['NEXT_PUBLIC_SUPABASE_URL','NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY'];
  for(const key of publicRequired)if(!get(publicEnv,key).trim())errors.push(`apps/public: missing ${key}`);
  for(const key of adminRequired)if(!get(adminEnv,key).trim())errors.push(`apps/admin: missing ${key}`);

  for(const [app,env] of [['public',publicEnv],['admin',adminEnv]]){
    const url=get(env,'NEXT_PUBLIC_SUPABASE_URL');
    const key=get(env,'NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY');
    if(url.includes('your-project-ref.')||key==='your-publishable-key')errors.push(`apps/${app}: replace Supabase placeholders with the correct project values`);
    if(key.startsWith('sb_secret_'))errors.push(`apps/${app}: a secret key cannot be used as NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY`);
    if(key.split('.').length===3){
      try {
        const payload=JSON.parse(Buffer.from(key.split('.')[1],'base64url').toString('utf8'));
        if(payload.role==='service_role'||payload.role==='supabase_admin')errors.push(`apps/${app}: a privileged JWT cannot be used as a public key`);
      }catch{/* Legacy anon keys are validated by Supabase at runtime. */}
    }
  }
  const publicUrl=get(publicEnv,'NEXT_PUBLIC_SUPABASE_URL');
  const adminUrl=get(adminEnv,'NEXT_PUBLIC_SUPABASE_URL');
  const siteUrl=get(publicEnv,'NEXT_PUBLIC_SITE_URL');
  const publicKey=get(publicEnv,'NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY');
  const adminKey=get(adminEnv,'NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY');
  if(publicKey&&adminKey&&publicKey!==adminKey)warnings.push('Public and admin publishable keys differ; verify both belong to the intended Supabase project.');
  if(publicUrl&&!validOrigin(publicUrl,true))errors.push('apps/public: NEXT_PUBLIC_SUPABASE_URL must be an HTTPS origin');
  if(adminUrl&&!validOrigin(adminUrl,true))errors.push('apps/admin: NEXT_PUBLIC_SUPABASE_URL must be an HTTPS origin');
  if(publicUrl&&adminUrl&&publicUrl.replace(/\/$/,'')!==adminUrl.replace(/\/$/,''))errors.push('The public and admin apps must use the same Supabase project URL');
  if(siteUrl&&!validOrigin(siteUrl,true))errors.push('apps/public: NEXT_PUBLIC_SITE_URL must be an HTTPS origin without a path');

  for(const key of ['SUPABASE_SERVICE_ROLE_KEY','NEXT_PUBLIC_SUPABASE_SERVICE_ROLE_KEY','NEXT_PUBLIC_R2_SECRET_ACCESS_KEY','NEXT_PUBLIC_SUPABASE_DB_URL']){
    if(publicEnv[key]||processEnv[key]&&key.startsWith('NEXT_PUBLIC_'))errors.push(`apps/public: remove sensitive variable ${key}; secrets must never be exposed through NEXT_PUBLIC_`);
  }
  const publicProvider=(get(publicEnv,'STORAGE_PROVIDER')||'supabase').toLowerCase();
  const adminProvider=(get(adminEnv,'STORAGE_PROVIDER')||'supabase').toLowerCase();
  if(!['supabase','r2'].includes(publicProvider)||!['supabase','r2'].includes(adminProvider))errors.push('STORAGE_PROVIDER must be supabase or r2');
  if(publicProvider!==adminProvider)errors.push('The public and admin apps must use the same STORAGE_PROVIDER');
  const provider=adminProvider;
  if(provider==='r2'){
    for(const app of ['public','admin']){
      const env=app==='public'?publicEnv:adminEnv;
      for(const key of ['R2_ACCOUNT_ID','R2_BUCKET','R2_ACCESS_KEY_ID','R2_SECRET_ACCESS_KEY'])if(!get(env,key).trim())errors.push(`apps/${app}: missing ${key} while STORAGE_PROVIDER=r2`);
      const account=get(env,'R2_ACCOUNT_ID');
      const bucket=get(env,'R2_BUCKET');
      if(account&&!/^[a-f0-9]{32}$/i.test(account))errors.push(`apps/${app}: R2_ACCOUNT_ID must be a 32-character hexadecimal account id`);
      if(bucket&&!/^[a-z0-9][a-z0-9-]{1,61}[a-z0-9]$/.test(bucket))errors.push(`apps/${app}: R2_BUCKET has an invalid bucket name`);
    }
    if(!get(adminEnv,'SUPABASE_SERVICE_ROLE_KEY').trim())errors.push('apps/admin: missing SUPABASE_SERVICE_ROLE_KEY required for R2 upload registration');
  }
  if(get(publicEnv,'SEO_INDEXING')==='true'&&siteUrl&&!validOrigin(siteUrl,true))errors.push('SEO_INDEXING=true requires an HTTPS canonical site URL');
  if(get(publicEnv,'SEO_INDEXING')==='true'&&get(publicEnv,'VERCEL_ENV')==='preview')errors.push('SEO_INDEXING must be disabled in Vercel Preview');

  const gitignorePath=resolve(root,'.gitignore');
  const gitignore=existsSync(gitignorePath)?readFileSync(gitignorePath,'utf8'):'';
  if(!/^\.env\*$/m.test(gitignore)||!/^!\.env\.example$/m.test(gitignore))errors.push('.gitignore must ignore .env* while allowing .env.example');
  const trackedEnv=gitTracked.filter(path=>/(^|\/)\.env(?:\..+)?$/.test(path)&&!path.endsWith('.env.example'));
  if(trackedEnv.length)errors.push(`Git tracks private environment files: ${trackedEnv.join(', ')}`);

  if(!existsSync(resolve(root,'supabase/migrations/20261214001700_release_hardening.sql')))warnings.push('The Phase 15 database index migration has not been found in this checkout.');
  return {errors,warnings};
}

function main(){
  const result=validateReleaseEnvironment({
    publicEnv:readAppEnv('public'),
    adminEnv:readAppEnv('admin'),
    processEnv:process.env,
    gitTracked:(()=>{const r=spawnSync('git',['ls-files','-z'],{cwd:root,encoding:'utf8'});return r.status===0?r.stdout.split('\0').filter(Boolean):[];})(),
  });
  for(const warning of result.warnings)console.warn(`WARNING: ${warning}`);
  if(result.errors.length){
    console.error('Release preflight failed. Only variable names and file paths are shown; secret values are never printed.');
    for(const error of result.errors)console.error(`- ${error}`);
    process.exitCode=1;
    return;
  }
  console.log('Release preflight passed. Required environment names and origin settings are present.');
  console.log('No secret values were printed. Review the release and backup runbooks before production deployment.');
}

if(process.argv[1]&&resolve(process.argv[1])===fileURLToPath(import.meta.url))main();
