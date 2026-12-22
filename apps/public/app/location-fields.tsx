'use client';
import {useId,useState} from 'react';
import {countries,countryDialCodes,regionsByCountry} from '../lib/geo-data';

export function LocationFields({country:initialCountry='',region:initialRegion='',regions=regionsByCountry}:{country?:string;region?:string;regions?:Record<string,string[]>}) {
 const [country,setCountry]=useState(initialCountry);
 const [region,setRegion]=useState(initialRegion);
 const id=useId().replace(/:/g,'');
 const subdivisions=regions[country.trim()]??[];
 const knownCountry=Boolean(countryDialCodes[country.trim()]);
 return <>
  <label>الدولة<input name="country" list={id+'-countries'} value={country} onChange={event=>{setCountry(event.target.value);setRegion('');}} autoComplete="country-name" required minLength={2} maxLength={80}/></label>
  <datalist id={id+'-countries'}>{countries.map(name=><option key={name} value={name}/>)}</datalist>
  <label>المحافظة / الولاية / المنطقة<input name="region" list={subdivisions.length?id+'-regions':undefined} value={region} onChange={event=>setRegion(event.target.value)} autoComplete="address-level1" required minLength={2} maxLength={100}/></label>
  {subdivisions.length>0&&<datalist id={id+'-regions'}>{subdivisions.map(name=><option key={name} value={name}/>)}</datalist>}
  {!knownCountry&&country.trim()&&<small role="status">إذا لم تجد الدولة في الاقتراحات، تأكد من كتابتها بدقة واستخدم رقم هاتف دوليًا.</small>}
  <small role="status">مفتاح الاتصال: {countryDialCodes[country.trim()]??'أدخل رقمك بصيغته الدولية مع مفتاح الدولة'} — رقم الهاتف لا يُعد مؤكدًا حتى إجراء تحقق مستقل.</small>
 </>;
}

/** Phone and geography form fields share country state so the dialing code follows selection. */
export function StudentContactFields({country:initialCountry='',region:initialRegion='',phone:initialPhone='',regions=regionsByCountry}:{country?:string;region?:string;phone?:string;regions?:Record<string,string[]>}) {
 const [country,setCountry]=useState(initialCountry);
 const [region,setRegion]=useState(initialRegion);
 const [phone,setPhone]=useState(initialPhone);
 const id=useId().replace(/:/g,'');
 const subdivisions=regions[country.trim()]??[];
 const knownCountry=Boolean(countryDialCodes[country.trim()]);
 function selectCountry(value:string) {
  const previous=countryDialCodes[country.trim()];
  const next=countryDialCodes[value.trim()];
  setCountry(value);setRegion('');
  setPhone(old=>{
   if(!next)return old;
   if(!old.trim())return next;
   if(previous&&old.trim()===previous)return next;
   return old;
  });
 }
 return <>
  <label>الدولة<input name="country" list={id+'-countries'} value={country} onChange={event=>selectCountry(event.target.value)} autoComplete="country-name" required minLength={2} maxLength={80}/></label>
  <datalist id={id+'-countries'}>{countries.map(name=><option key={name} value={name}/>)}</datalist>
  <label>المحافظة / الولاية / المنطقة<input name="region" list={subdivisions.length?id+'-regions':undefined} value={region} onChange={event=>setRegion(event.target.value)} autoComplete="address-level1" required minLength={2} maxLength={100}/></label>
  {subdivisions.length>0&&<datalist id={id+'-regions'}>{subdivisions.map(name=><option key={name} value={name}/>)}</datalist>}
  <label>رقم الهاتف الدولي<input name="phone" type="tel" dir="ltr" value={phone} onChange={event=>setPhone(event.target.value)} autoComplete="tel" required minLength={7} maxLength={25} pattern="[+]?[0-9 ()-]{7,25}" placeholder={countryDialCodes[country.trim()]??'+201000000000'}/></label>
  {!knownCountry&&country.trim()&&<small role="status">الدولة غير موجودة في قائمة مفاتيح الاتصال الحالية. يمكنك إدخال رقم دولي يبدأ بعلامة +.</small>}
  <small role="status">مفتاح الدولة {countryDialCodes[country.trim()]??'غير معروف؛ أدخل الرقم الدولي كاملًا'}. يُضاف تلقائيًا عند اختيار الدولة إن كان الحقل فارغًا. لا يُعد الرقم مؤكدًا قبل التحقق الفعلي.</small>
 </>;
}
