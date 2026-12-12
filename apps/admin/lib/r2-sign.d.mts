export type R2Config={account:string;bucket:string;keyId:string;secret:string};
export function signR2(input:R2Config & {path:string;method?:'GET'|'HEAD'|'PUT';expires?:number;headers?:Record<string,string>;now?:Date}):string;
export function r2Config():R2Config;
export function r2Read(bucket:string,path:string):string|null;
