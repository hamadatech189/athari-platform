'use client';
import {Button,StateCard} from '@athari/shared/ui';
export default function ErrorPage({reset}:{error:Error&{digest?:string};reset:()=>void}){return <main className="shell section-block"><StateCard title="تعذر تحميل المحتوى" description="تحقق من الاتصال ثم أعد المحاولة." error><Button onClick={reset}>إعادة المحاولة</Button></StateCard></main>;}
