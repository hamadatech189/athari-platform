import {publicMetadata} from '../../lib/seo';
export const metadata=publicMetadata('/about','عن المنصة');
import {identity} from '../../lib/identity';
import { DEVELOPER } from '@athari/shared';
import { Header, Footer } from '../site-chrome';
export default async function About() { const b=await identity();return <><Header/><main id="main" className="shell section-block"><article className="panel"><span className="eyebrow">عن المنصة</span><h1>{b.name}</h1><p className="muted">مشروع رقمي لحفظ ونشر التراث العلمي والدعوي، وتنظيم الدروس والكتب والتفريغات والسلاسل والمقاطع والفتاوى في أرشيف واحد.</p><p className="notice">لا تُنسب مادة أو فتوى إلى الشيخ دون مصدر موثق. جميع الحقوق المتعلقة بالمحتوى والتراث لأصحابها وأصحاب الحقوق المعنيين.</p><p>تُجمع إحصاءات تشغيلية محدودة من الحسابات المسجلة، مثل فتح المواد وبدء الاستماع والبحث حسب القسم، دون تخزين نص البحث ضمن الإحصاءات. تُحفظ معرفات منع التكرار مؤقتًا لتنظيم العدّ.</p><p style={{marginTop:24}}>{DEVELOPER}</p></article></main><Footer/></>; }
