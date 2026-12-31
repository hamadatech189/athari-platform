export function requestNonce():string;
export function securityPolicy(nonce:string,config?:{development?:boolean;supabaseUrl?:string;r2Account?:string;publicSite?:boolean}):string;
export function allowedMutation(method:string,originHeader:string|null,fetchSite:string|null,requestOrigin:string):boolean;
export function consumeSensitiveRequest(key:string,now?:number,limit?:number,windowMs?:number):boolean;
export function knownPublicPath(path:string):boolean;
export function errorDocument(code:403|404|500):string;
