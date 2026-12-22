'use client';
import {useState} from 'react';

const countries=['مصر','السعودية','الإمارات العربية المتحدة','الكويت','قطر','البحرين','عمان','اليمن','الأردن','فلسطين','لبنان','سوريا','العراق','السودان','ليبيا','تونس','الجزائر','المغرب','موريتانيا','الصومال','جيبوتي','جزر القمر','تركيا','الولايات المتحدة','المملكة المتحدة','ألمانيا','فرنسا','كندا','أستراليا','إندونيسيا','ماليزيا','باكستان','الهند'];
const egyptRegions=['القاهرة','الجيزة','الإسكندرية','القليوبية','الشرقية','الدقهلية','الغربية','المنوفية','البحيرة','كفر الشيخ','دمياط','بورسعيد','الإسماعيلية','السويس','شمال سيناء','جنوب سيناء','الفيوم','بني سويف','المنيا','أسيوط','سوهاج','قنا','الأقصر','أسوان','البحر الأحمر','الوادي الجديد','مطروح'];

export function LocationFields({country:initialCountry='',region:initialRegion=''}:{country?:string;region?:string}) {
 const [country,setCountry]=useState(initialCountry);
 const [region,setRegion]=useState(initialRegion);
 return <>
  <label>الدولة<input name="country" list="country-suggestions" value={country} onChange={event=>{setCountry(event.target.value);setRegion('');}} autoComplete="country-name" required minLength={2} maxLength={80}/></label>
  <datalist id="country-suggestions">{countries.map(name=><option key={name} value={name}/>)}</datalist>
  <label>المحافظة / الولاية / المنطقة<input name="region" list={country.trim()==='مصر'?'egypt-region-suggestions':undefined} value={region} onChange={event=>setRegion(event.target.value)} autoComplete="address-level1" required minLength={2} maxLength={100}/></label>
  <datalist id="egypt-region-suggestions">{egyptRegions.map(name=><option key={name} value={name}/>)}</datalist>
 </>;
}
