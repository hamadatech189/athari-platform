'use client';
export default function ErrorPage({reset}:{error:Error&{digest?:string};reset:()=>void}){return <main className="shell section-block"><h1>تعذر تحميل المحتوى</h1><p className="notice">تحقق من الاتصال ثم أعد المحاولة.</p><button className="archive-button" onClick={reset}>إعادة المحاولة</button></main>;}
