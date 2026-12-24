import {publicMetadata} from '../../lib/seo';
export const metadata=publicMetadata('/live','البث المباشر');
import {Frame} from '../archive-ui';
import {YouTubePlayer} from '../players';
import {liveSetting} from '../../lib/experience';
import {requireAccount} from '../../lib/require-account';
export const dynamic='force-dynamic';
export default async function Page(){await requireAccount('/live');const live=await liveSetting();return <Frame><span className="eyebrow">مجالس العلم</span><h1>البث المباشر</h1>{live?<article className="panel"><h2>{live.title}</h2><p>البث متاح بحسب إعدادات الإدارة. حالة البث الفعلية تظهر داخل YouTube.</p><YouTubePlayer id={live.id} title={live.title}/></article>:<p className="notice">لا يوجد بث مفعّل حاليًا.</p>}</Frame>}
