import {archive} from './archive';
import {regionsByCountry} from './geo-data';
export async function geoRegions(){
 const {data,error}=await archive().from('site_settings').select('value').eq('key','geo_regions').eq('is_public',true).maybeSingle();
 if(error||!data?.value||typeof data.value!=='object'||Array.isArray(data.value))return regionsByCountry;
 const result:Record<string,string[]>={...regionsByCountry};
 for(const [country,value] of Object.entries(data.value as Record<string,unknown>)){
  if(!country||country.length>80||!Array.isArray(value))continue;
  const regions=value.filter((v):v is string=>typeof v==='string'&&v.trim().length>=2&&v.length<=100).slice(0,150);
  if(regions.length)result[country]=[...new Set(regions)];
 }
 return result;
}
