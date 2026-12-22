'use server';
import {redirect} from 'next/navigation';
import {requireOwner} from '../../lib/access';
export async function saveGeoRegions(form:FormData){
 const {c}=await requireOwner();
 const country=String(form.get('country')??'').trim();
 const lines=String(form.get('regions')??'').split(/\r?\n/).map(x=>x.trim()).filter(Boolean);
 if(country.length<2||country.length>80||lines.length<1||lines.length>150||lines.some(x=>x.length<2||x.length>100))redirect('/geography?error=validation');
 const {data,error}=await c.from('site_settings').select('value').eq('key','geo_regions').maybeSingle();
 if(error)redirect('/geography?error=storage');
 const current=data?.value&&typeof data.value==='object'&&!Array.isArray(data.value)?data.value as Record<string,unknown>:{};
 if(country==='__proto__'||country==='constructor'||country==='prototype')redirect('/geography?error=validation');
 const value={...current,[country]:[...new Set(lines)]};
 const saved=await c.from('site_settings').upsert({key:'geo_regions',value,is_public:true},{onConflict:'key'}).select('key').single();
 if(saved.error||!saved.data)redirect('/geography?error=storage');
 redirect('/geography?saved=1');
}
