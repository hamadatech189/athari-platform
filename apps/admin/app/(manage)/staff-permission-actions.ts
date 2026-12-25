'use server';
import {redirect} from 'next/navigation';
import {requireOwner} from '../../lib/access';

const uuid=/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

export async function saveUserPermissionOverride(form:FormData){
 const {c}=await requireOwner();
 const userId=String(form.get('user_id')??'');
 const permission=String(form.get('permission_key')??'');
 const mode=String(form.get('mode')??'');
 if(!uuid.test(userId)||!/^[a-z][a-z0-9._-]{2,90}$/.test(permission)||
    !['inherit','allow','deny'].includes(mode))redirect('/administrators?error=permission');
 const {error}=await c.rpc('admin_set_user_permission_override',{
  p_user_id:userId,p_permission_key:permission,p_mode:mode
 });
 if(error)redirect(`/administrators?staff=${userId}&error=permission`);
 redirect(`/administrators?staff=${userId}&saved=permission`);
}
