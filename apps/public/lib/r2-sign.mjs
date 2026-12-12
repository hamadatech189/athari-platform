// Server-side AWS Signature V4 for a private R2 bucket. Never import into client components.
import {createHash,createHmac} from 'node:crypto';
const enc=s=>encodeURIComponent(s).replace(/[!'()*]/g,c=>'%'+c.charCodeAt(0).toString(16).toUpperCase());
const hash=s=>createHash('sha256').update(s).digest('hex');
const hmac=(k,s)=>createHmac('sha256',k).update(s).digest();
export function signR2({account,bucket,keyId,secret,path,method='GET',expires=3600,headers={},now=new Date()}){
 if(!/^[a-f0-9]{32}$/i.test(account)||!/^([a-z0-9][a-z0-9-]{1,61}[a-z0-9])$/.test(bucket)||!keyId||!secret||!/^[-a-zA-Z0-9_]+\/[-a-zA-Z0-9_]+\.[a-z0-9]+$/.test(path)||!['GET','HEAD','PUT'].includes(method)||!Number.isInteger(expires)||expires<1||expires>3600)throw new Error('Invalid R2 configuration');
 const host=account+'.r2.cloudflarestorage.com', uri='/'+[bucket,...path.split('/')].map(enc).join('/');
 const date=now.toISOString().replace(/[:-]|\.\d{3}/g,''),day=date.slice(0,8),scope=day+'/auto/s3/aws4_request';
 const h={...headers,host};const keys=Object.keys(h).sort();const signed=keys.join(';');
 const canonicalHeaders=keys.map(k=>k+':'+String(h[k]).trim().replace(/\s+/g,' ')+'\n').join('');
 const query=Object.entries({'X-Amz-Algorithm':'AWS4-HMAC-SHA256','X-Amz-Credential':keyId+'/'+scope,'X-Amz-Date':date,'X-Amz-Expires':String(expires),'X-Amz-SignedHeaders':signed}).map(([k,v])=>[enc(k),enc(v)]).sort((a,b)=>a[0]<b[0]?-1:a[0]>b[0]?1:0).map(([k,v])=>k+'='+v).join('&');
 const request=[method,uri,query,canonicalHeaders,signed,'UNSIGNED-PAYLOAD'].join('\n');
 const signing=hmac(hmac(hmac(hmac('AWS4'+secret,day),'auto'),'s3'),'aws4_request');
 const signature=hmac(signing,['AWS4-HMAC-SHA256',date,scope,hash(request)].join('\n')).toString('hex');
 return 'https://'+host+uri+'?'+query+'&X-Amz-Signature='+signature;
}
export function r2Config(){return {account:process.env.R2_ACCOUNT_ID??'',bucket:process.env.R2_BUCKET??'',keyId:process.env.R2_ACCESS_KEY_ID??'',secret:process.env.R2_SECRET_ACCESS_KEY??''};}
export function r2Read(bucket,path){try{const cfg=r2Config();if(bucket!==cfg.bucket)return null;return signR2({...cfg,path});}catch{return null;}}
