import {identityArt} from '../../../lib/identity';
export const dynamic='force-dynamic';
export async function GET(request:Request){const b=await identityArt();return new Response(null,{status:307,headers:{Location:b.icon??new URL('/icon.png',request.url).href,'Cache-Control':'no-store'}});}
