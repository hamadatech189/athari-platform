'use client';
export default function ErrorPage({reset}:{error:Error;reset:()=>void}){return <section className="m-card"><h1>تعذر إتمام الطلب</h1><p>تحقق من الاتصال وصحة البيانات ثم حاول مرة أخرى.</p><button onClick={reset}>إعادة المحاولة</button></section>;}
