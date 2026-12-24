'use client';
import {useEffect,useState,useSyncExternalStore} from 'react';
const subscribeSupport = () => () => {};
const getSupport = () => typeof window !== 'undefined' && 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window;
const serverSupport = () => false;
export function PushControl({publicKey}:{publicKey:string}){
 const supported=useSyncExternalStore(subscribeSupport,getSupport,serverSupport);const [enabled,setEnabled]=useState(false),[busy,setBusy]=useState(false),[message,setMessage]=useState('');
useEffect(()=>{if(supported&&Notification.permission==='granted')navigator.serviceWorker.getRegistration('/').then(r=>r?.pushManager.getSubscription()??null).then(s=>setEnabled(!!s)).catch(()=>{});},[supported]);
 async function toggle(){setBusy(true);setMessage('');try{
  if(!publicKey){setMessage('خدمة الإشعارات غير مهيأة بعد.');return;}
  const reg=await navigator.serviceWorker.register('/sw.js');
  if(enabled){const sub=await reg.pushManager.getSubscription();if(sub){const response=await fetch('/api/push-subscription',{method:'DELETE',headers:{'Content-Type':'application/json'},body:JSON.stringify({endpoint:sub.endpoint})});if(!response.ok)throw new Error('remove');await sub.unsubscribe();}setEnabled(false);setMessage('تم إيقاف إشعارات المتصفح.');return;}
  const permission=await Notification.requestPermission();if(permission!=='granted'){setMessage('لم تسمح بإرسال الإشعارات.');return;}
  const raw=publicKey.replace(/-/g,'+').replace(/_/g,'/');const padded=raw+'='.repeat((4-raw.length%4)%4);const bytes=Uint8Array.from(atob(padded),c=>c.charCodeAt(0));
  const sub=await reg.pushManager.subscribe({userVisibleOnly:true,applicationServerKey:bytes});
  const res=await fetch('/api/push-subscription',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(sub.toJSON())});
  if(!res.ok)throw new Error('save');setEnabled(true);setMessage('تم تفعيل إشعارات المتصفح على هذا الجهاز.');
 }catch{setMessage('تعذر إعداد الإشعارات. تحقق من اتصالك وإعدادات المتصفح.');}finally{setBusy(false);}}
 if(!supported)return <p className="notice">هذا المتصفح لا يدعم إشعارات الويب أو أن الصفحة ليست عبر HTTPS.</p>;
 return <section className="auth-form"><h2>إشعارات المتصفح</h2><p>تصل إليك التنبيهات حتى عند عدم فتح صفحة المنصة، إذا كان المتصفح والنظام يسمحان بذلك.</p><button type="button" onClick={toggle} disabled={busy}>{busy?'جارٍ التنفيذ…':enabled?'إيقاف إشعارات هذا الجهاز':'تفعيل إشعارات هذا الجهاز'}</button>{message&&<p role="status">{message}</p>}</section>;
}
