import {supabase} from '../../../lib/supabase';
import {ISLAMIC_COUNTRIES} from '../../../lib/islamic-countries';

const pageSize=250;
const uuid=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const headers={'Cache-Control':'public, max-age=300'};
export async function GET(request:Request){
 const params=new URL(request.url).searchParams;
 const country=params.get('country'),area=params.get('area'),cursor=params.get('offset')??'0';
 if((!!country===!!area)||country&&!ISLAMIC_COUNTRIES.some(([code])=>code===country)||area&&!uuid.test(area)||!/^\d{1,5}$/.test(cursor))
  return Response.json({error:'طلب جغرافي غير صالح'},{status:400});
 const offset=Number(cursor);
 const c=await supabase();
 const query=country
  ?c.from('geo_admin_areas').select('id,name_ar').eq('country_code',country)
  :c.from('geo_localities').select('id,name_ar').eq('admin_area_id',area!);
 const {data,error}=await query.order('name_ar').order('id').range(offset,offset+pageSize);
 if(error)return Response.json({error:'تعذر تحميل القائمة الجغرافية'},{status:503,headers:{'Cache-Control':'no-store'}});
 const rows=data??[];
 return Response.json({items:rows.slice(0,pageSize),next:rows.length>pageSize?offset+pageSize:null},{headers});
}
