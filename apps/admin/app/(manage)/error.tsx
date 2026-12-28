'use client';
import {Button,StateCard} from '@athari/shared/ui';
export default function ErrorPage({reset}:{error:Error;reset:()=>void}){return <StateCard title="تعذر إتمام الطلب" description="تحقق من الاتصال وصحة البيانات ثم حاول مرة أخرى." error><Button onClick={reset}>إعادة المحاولة</Button></StateCard>;}
