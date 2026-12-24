import Link from 'next/link';
import { Header, Footer } from '../site-chrome';
import { TasbeehClient } from '../tasbeeh-client';
import { publicMetadata } from '../../lib/seo';

export const metadata = publicMetadata('/tasbeeh', 'المسبحة الإلكترونية', 'مسبحة إلكترونية لحفظ وردك وتقدمك على جهازك.');
export default function TasbeehPage() {
  return <><Header/><main id="main" className="shell ath-tasbeeh-page"><nav className="ath-breadcrumb"><Link href="/">الرئيسية</Link><span>/</span><span>المسبحة الإلكترونية</span></nav><header className="ath-tasbeeh-hero"><span>مساحة للذكر والطمأنينة</span><h1>اذكر الله حيثما كنت</h1><p>اجعل لك وردًا يسيرًا، وتابع تقدمك بهدوء دون الحاجة إلى تسجيل الدخول.</p></header><TasbeehClient/><section className="ath-tasbeeh-encourage"><h2>رفيق رحلتك العلمية</h2><p>يمكنك أيضًا استكشاف الدروس والسلاسل العلمية وحفظ ما تود الرجوع إليه في مكتبتك الشخصية.</p><div><Link href="/series">استكشف السلاسل العلمية</Link><Link href="/register">أنشئ حسابك واحفظ مكتبتك</Link></div></section></main><Footer/></>;
}
