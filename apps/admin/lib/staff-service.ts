import {createClient} from '@supabase/supabase-js';

export const staffAuthEmail=(username:string)=>username+'@staff.imam-alathri.cc';

export function staffService(){
 const url=process.env.NEXT_PUBLIC_SUPABASE_URL;
 const key=process.env.SUPABASE_SERVICE_ROLE_KEY;
 if(!url||!key)throw new Error('Missing server-side Supabase service configuration');
 // This privileged client must only be imported from server actions.
 return createClient(url,key,{auth:{persistSession:false,autoRefreshToken:false}});
}
