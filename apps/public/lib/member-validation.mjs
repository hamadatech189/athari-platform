export function validBirthDate(value,today=new Date().toISOString().slice(0,10)){
 if(typeof value!=='string'||!/^\d{4}-\d{2}-\d{2}$/.test(value))return false;
 const date=new Date(value+'T00:00:00Z');
 return Number.isFinite(date.getTime())&&date.toISOString().slice(0,10)===value&&value>='0001-01-01'&&value<today;
}
export const validPhone=value=>typeof value==='string'&&/^\+?[0-9]{7,15}$/.test(value.trim());
