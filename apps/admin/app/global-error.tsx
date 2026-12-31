'use client';
import Link from 'next/link';
import {EditionStatus} from '@athari/shared/edition-status';
import {Button} from '@athari/shared/ui';
import './globals.css';
import '@athari/shared/heritage-edition.css';
export default function GlobalError({reset}:{error:Error&{digest?:string};reset:()=>void}){
 return <html lang="ar" dir="rtl"><body><EditionStatus code="500" title="تعذر تحميل المنصة" description="حدث خطأ مؤقت غير متوقع. يرجى إعادة المحاولة."><Button onClick={reset}>إعادة المحاولة</Button><Link href="/">العودة إلى البداية</Link></EditionStatus></body></html>;
}
