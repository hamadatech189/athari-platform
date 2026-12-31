'use client';
import Link from 'next/link';
import {EditionStatus} from '@athari/shared/edition-status';
import {Button} from '@athari/shared/ui';
export default function ErrorPage({reset}:{error:Error&{digest?:string};reset:()=>void}){
 return <EditionStatus code="500" title="تعذر إتمام الطلب" description="حدث خطأ أثناء تحميل البيانات أو الاتصال بالخادم. جرّب مرة أخرى، أو ارجع إلى البداية."><Button onClick={reset}>إعادة المحاولة</Button><Link href="/" className="ath-ui-button ath-ui-button--secondary">الصفحة الرئيسية</Link></EditionStatus>;
}
