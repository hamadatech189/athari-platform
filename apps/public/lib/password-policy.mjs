export function strongPassword(value){
 return typeof value==='string'&&value.length>=12&&value.length<=128&&new TextEncoder().encode(value).length<=72&&
  /\p{L}/u.test(value)&&/[0-9]/.test(value)&&!/^(.)\1+$/u.test(value);
}
