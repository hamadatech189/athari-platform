import Link from 'next/link';
import {Bell} from 'lucide-react';
import {FloatingPopover} from '@athari/shared/overlay';
import type {AdminIdentity} from '../../lib/access';

export async function AdminAlertBell({identity}:{identity:AdminIdentity}){
 const {c}=identity;
 const [list,count]=await Promise.all([c.from('admin_notifications').select('id,title,body,href,created_at,admin_notification_reads(read_at)').order('created_at',{ascending:false}).limit(5),c.rpc('admin_unread_notifications')]);
 const unread=Number(count.data??0);
 return <FloatingPopover label={'إشعارات الإدارة: '+unread+' غير مقروءة'} triggerClassName="admin-alert-bell" panelClassName="admin-alert-popover" trigger={<><Bell size={18} aria-hidden="true"/>{unread>0&&<span>{unread>99?'99+':unread}</span>}</>}>
  <strong>إشعارات الإدارة</strong>{(list.data??[]).map(x=><Link key={x.id} href={x.href}><strong>{x.title}</strong>{x.body&&<small>{x.body}</small>}<small>{new Date(x.created_at).toLocaleString('ar-EG')}{!x.admin_notification_reads?.length?' · جديد':''}</small></Link>)}{!list.data?.length&&<p>لا توجد إشعارات.</p>}<Link href="/admin-notifications">كل الإشعارات ←</Link>
 </FloatingPopover>;
}
