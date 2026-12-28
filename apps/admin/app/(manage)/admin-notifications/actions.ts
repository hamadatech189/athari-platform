'use server';
import {redirect} from 'next/navigation';import {requireAdmin} from '../../../lib/access';import {z} from 'zod';
export async function markAdminRead(f:FormData){const {c}=await requireAdmin();const raw=String(f.get('id')??'');const p=z.string().uuid().safeParse(raw);if(raw&&!p.success)redirect('/admin-notifications?error=1');const r=await c.rpc('admin_mark_notifications_read',{p_notification:raw||null});redirect('/admin-notifications'+(r.error?'?error=1':''));}
