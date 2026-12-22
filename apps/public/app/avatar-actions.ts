'use server';
import {redirect} from 'next/navigation';
import {supabase} from '../lib/supabase';

const bucket='student-avatars';
const maxBytes=2*1024*1024;
function imageType(bytes:Uint8Array):string|null {
 if(bytes.length>=3&&bytes[0]===0xff&&bytes[1]===0xd8&&bytes[2]===0xff)return 'image/jpeg';
 if(bytes.length>=8&&[137,80,78,71,13,10,26,10].every((n,i)=>bytes[i]===n))return 'image/png';
 if(bytes.length>=12&&String.fromCharCode(...bytes.slice(0,4))==='RIFF'&&String.fromCharCode(...bytes.slice(8,12))==='WEBP')return 'image/webp';
 return null;
}
export async function uploadStudentAvatar(form:FormData){
 const c=await supabase();const {data:{user},error:authError}=await c.auth.getUser();
 if(authError||!user)redirect('/login');
 const file=form.get('avatar');
 if(!(file instanceof File)||file.size===0||file.size>maxBytes)redirect('/account?avatar_error=size');
 const bytes=new Uint8Array(await file.arrayBuffer());
 const mime=imageType(bytes);
 if(!mime||mime!==file.type)redirect('/account?avatar_error=format');
 const path=user.id+'/avatar';
 const {error:uploadError}=await c.storage.from(bucket).upload(path,bytes,{upsert:true,contentType:mime,cacheControl:'60'});
 if(uploadError)redirect('/account?avatar_error=storage');
 const {error:profileError}=await c.from('profiles').update({avatar_path:path}).eq('id',user.id);
 if(profileError)redirect('/account?avatar_error=profile');
 redirect('/account?avatar_saved=1');
}
export async function removeStudentAvatar(){
 const c=await supabase();const {data:{user},error:authError}=await c.auth.getUser();
 if(authError||!user)redirect('/login');
 const path=user.id+'/avatar';
 const {error:deleteError}=await c.storage.from(bucket).remove([path]);
 if(deleteError)redirect('/account?avatar_error=storage');
 const {error:profileError}=await c.from('profiles').update({avatar_path:null}).eq('id',user.id);
 if(profileError)redirect('/account?avatar_error=profile');
 redirect('/account?avatar_removed=1');
}
