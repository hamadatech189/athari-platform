'use server';
import {redirect} from 'next/navigation';
import {supabase} from '../../lib/supabase';
export async function requestAccountClosure(form:FormData){
 const client=await supabase();const {data:{user},error:authError}=await client.auth.getUser();
 if(authError||!user)redirect('/login');
 const confirmation=form.get('confirmation');
 const reason=String(form.get('reason')??'').trim();
 if(confirmation!=='إغلاق حسابي'||reason.length>1000)redirect('/account-closure?error=validation');
 const {data:existing,error:readError}=await client.from('account_closure_requests').select('id').eq('user_id',user.id).in('status',['pending','reviewing']).limit(1);
 if(readError)redirect('/account-closure?error=server');
 if(existing?.length)redirect('/account-closure?pending=1');
 const {error}=await client.from('account_closure_requests').insert({user_id:user.id,reason:reason||null,status:'pending'});
 if(error)redirect('/account-closure?error=server');
 redirect('/account-closure?requested=1');
}
