import Link from 'next/link';
import {Bell} from 'lucide-react';
import {FloatingPopover} from '@athari/shared/overlay';
import {supabase} from '../lib/supabase';

export async function NotificationBell({client,userId}:{client:Awaited<ReturnType<typeof supabase>>;userId?:string}){
 if(!userId)return <Link href="/login?next=%2Fnotifications" className="ath-icon-btn" aria-label="الإشعارات"><Bell size={20}/></Link>;
 const [n,r]=await Promise.all([client.from('user_notifications').select('id',{count:'exact',head:true}).eq('user_id',userId).is('read_at',null),client.from('user_notifications').select('id,title,body,href,created_at,read_at').eq('user_id',userId).order('created_at',{ascending:false}).limit(5)]);
 return <FloatingPopover label={'الإشعارات، '+(n.count??0)+' غير مقروءة'} triggerClassName="ath-icon-btn ath-notification-bell" panelClassName="ath-notification-popover" trigger={<><Bell size={20}/>{(n.count??0)>0&&<span className="notification-count">{(n.count??0)>99?'99+':n.count}</span>}</>}>
  <strong>الإشعارات</strong>{(r.data??[]).map(x=><Link key={x.id} href={x.href}><strong>{x.title}</strong>{x.body&&<small>{x.body}</small>}<small>{new Date(x.created_at).toLocaleString('ar-EG')}{!x.read_at?' · جديد':''}</small></Link>)}{!r.data?.length&&<p>لا توجد إشعارات جديدة.</p>}<Link href="/notifications">كل الإشعارات ←</Link>
 </FloatingPopover>;
}
