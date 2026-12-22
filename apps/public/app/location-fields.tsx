'use client';
import {useId,useState} from 'react';
import {countries,countryDialCodes,regionsByCountry} from '../lib/geo-data';

export function LocationFields({country:initialCountry='',region:initialRegion=''}:{country?:string;region?:string}) {
 const [country,setCountry]=useState(initialCountry);
 const [region,setRegion]=useState(initialRegion);
 const id=useId().replace(/:/g,'');
 const subdivisions=regionsByCountry[country.trim()]??[];
 return <>
  <label>الدولة<input name="country" list={id+'-countries'} value={country} onChange={event=>{setCountry(event.target.value);setRegion('');}} autoComplete="country-name" required minLength={2} maxLength={80}/></label>
  <datalist id={id+'-countries'}>{countries.map(name=><option key={name} value={name}/>)}</datalist>
  <label>المحافظة / الولاية / المنطقة<input name="region" list={subdivisions.length?id+'-regions':undefined} value={region} onChange={event=>setRegion(event.target.value)} autoComplete="address-level1" required minLength={2} maxLength={100}/></label>
  {subdivisions.length>0&&<datalist id={id+'-regions'}>{subdivisions.map(name=><option key={name} value={name}/>)}</datalist>}
  <small role="status">مفتاح الاتصال: {countryDialCodes[country.trim()]??'أدخل رقمك بصيغته الدولية مع مفتاح الدولة'} — رقم الهاتف لا يُعد مؤكدًا حتى إجراء تحقق مستقل.</small>
 </>;
}
