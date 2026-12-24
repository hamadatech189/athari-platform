'use client';
import {useEffect,useState,useMemo} from 'react';
type Country={code:string;name:string};
type Place={id:string;name_ar:string};
type Results={key:string;items:Place[];error:boolean};
const CUSTOM='__custom__';

function usePlaces(kind:'country'|'area',key:string){
 const [result,setResult]=useState<Results>({key:'',items:[],error:false});
 const [retry,setRetry]=useState(0);
 useEffect(()=>{
  if(!key||key===CUSTOM)return;
  const controller=new AbortController();
  async function load(){
   const places:Place[]=[];
   let offset:number|null=0;
   try{
    while(offset!==null){
     const response=await fetch('/api/geography?'+new URLSearchParams({[kind]:key,offset:String(offset)}),{signal:controller.signal});
     if(!response.ok)throw new Error('lookup');
     const page=await response.json() as {items:Place[];next:number|null};
     places.push(...page.items);
     if(page.next!==null&&(!Number.isInteger(page.next)||page.next<=offset||page.next>99999))throw new Error('Invalid pagination');
     offset=page.next;
    }
    if(!controller.signal.aborted)setResult({key,items:places,error:false});
   }catch{if(!controller.signal.aborted)setResult({key,items:[],error:true});}
  }
  void load();
  return()=>controller.abort();
 },[kind,key,retry]);
 return {items:result.key===key?result.items:[],loading:!!key&&key!==CUSTOM&&result.key!==key,error:result.key===key&&result.error,retry:()=>{setResult({key:'',items:[],error:false});setRetry(x=>x+1);}};
}
export function GeoFields({countries,initialCountry='',initialAreaName='',initialLocality=''}:{countries:Country[];initialCountry?:string;initialAreaName?:string;initialLocality?:string}){
 const [country,setCountry]=useState(initialCountry),[areaName,setAreaName]=useState(initialAreaName),[locality,setLocality]=useState(initialLocality);
 const [customArea,setCustomArea]=useState(false),[customLocality,setCustomLocality]=useState(false);
 const areas=usePlaces('country',country);
 const availableAreas=useMemo(()=>areas.items,[areas.items]);
 const selectedArea=availableAreas.find(x=>x.name_ar===areaName);
 const localities=usePlaces('area',!customArea&&selectedArea?selectedArea.id:'');
 const availableLocalities=useMemo(()=>localities.items,[localities.items]);
 const countryName=countries.find(x=>x.code===country)?.name??'';
 const manualArea=customArea||!availableAreas.length||!!areaName&&!selectedArea;
 const manualLocality=customLocality||!availableLocalities.length||!!locality&&!availableLocalities.some(x=>x.name_ar===locality);
 return <>
  <label>الدولة<select name="country_code" required value={country} onChange={e=>{setCountry(e.target.value);setAreaName('');setLocality('');setCustomArea(false);setCustomLocality(false)}}><option value="" disabled>اختر الدولة</option>{countries.map(c=><option key={c.code} value={c.code}>{c.name}</option>)}</select></label>
  <input type="hidden" name="country_name" value={countryName}/>
  <label>المحافظة / الولاية{availableAreas.length>0&&<select required value={manualArea&&areaName||customArea?CUSTOM:areaName} onChange={e=>{setCustomArea(e.target.value===CUSTOM);setAreaName(e.target.value===CUSTOM?'':e.target.value);setLocality('');setCustomLocality(false)}}><option value="">اختر المحافظة / الولاية</option>{availableAreas.map(x=><option key={x.id} value={x.name_ar}>{x.name_ar}</option>)}<option value={CUSTOM}>غير موجودة – إدخال يدوي</option></select>}
  {manualArea?<input name="administrative_area" required minLength={2} maxLength={100} value={areaName} onChange={e=>{setAreaName(e.target.value);setLocality('')}} placeholder="اكتب المحافظة / الولاية"/>:<input type="hidden" name="administrative_area" value={areaName}/>}</label>
  {areas.loading&&<small role="status">جاري تحميل المحافظات…</small>}{areas.error&&<p role="status">تعذر تحميل المحافظات. يمكنك إدخالها يدويًا. <button type="button" onClick={areas.retry}>إعادة المحاولة</button></p>}
  <label>المركز / المدينة{availableLocalities.length>0&&<select required value={manualLocality&&locality||customLocality?CUSTOM:locality} onChange={e=>{setCustomLocality(e.target.value===CUSTOM);setLocality(e.target.value===CUSTOM?'':e.target.value)}}><option value="">اختر المركز / المدينة</option>{availableLocalities.map(x=><option key={x.id} value={x.name_ar}>{x.name_ar}</option>)}<option value={CUSTOM}>غير موجودة – إدخال يدوي</option></select>}
  {manualLocality?<input name="locality" required minLength={2} maxLength={100} value={locality} onChange={e=>setLocality(e.target.value)} placeholder="اكتب المركز أو المدينة"/>:<input type="hidden" name="locality" value={locality}/>}</label>
  {localities.loading&&<small role="status">جاري تحميل المدن…</small>}{localities.error&&<p role="status">تعذر تحميل المدن. يمكنك إدخالها يدويًا. <button type="button" onClick={localities.retry}>إعادة المحاولة</button></p>}
 </>;
}
