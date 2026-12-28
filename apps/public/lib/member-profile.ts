import {z} from 'zod';
import {ISLAMIC_COUNTRIES} from './islamic-countries';

import {validBirthDate,validPhone} from './member-validation.mjs';
const name=z.string().trim().min(2).max(60);
const place=z.string().trim().min(2).max(100);
export const profileFields='first_name,middle_name,last_name,phone,country_code,country_name,administrative_area,locality,birth_date,gender,privacy_required,privacy_accepted_at,account_suspended';
export const profileSchema=z.object({
 first_name:name,middle_name:name,last_name:name,
 phone:z.string().trim().refine(validPhone),
 country_code:z.string().trim().length(2),country_name:place,
 administrative_area:place,locality:place,
 birth_date:z.string().refine(value=>validBirthDate(value)),gender:z.enum(['male','female'])
});
export function isSupportedCountry(code:string,name:string){
 return ISLAMIC_COUNTRIES.some(([countryCode,countryName])=>countryCode===code&&countryName===name);
}
export function profileComplete(value:unknown){
 const result=profileSchema.safeParse(value);
 return result.success&&isSupportedCountry(result.data.country_code,result.data.country_name);
}

export function needsPrivacy(value:unknown){const v=value&&typeof value==='object'?value as Record<string,unknown>:{};return v.privacy_required===true&&!v.privacy_accepted_at;}

export function isSuspended(value:unknown){return !!value&&typeof value==='object'&&(value as Record<string,unknown>).account_suspended===true;}
