import {publicMetadata,noIndex} from '../../lib/seo';
import {Listing} from '../archive-ui';
import {type Query} from '../../lib/archive';
const tabs=[{value:'audio',label:'الدروس الصوتية'},{value:'video',label:'الدروس المرئية'},{value:'series',label:'السلاسل العلمية'},{value:'transcript',label:'التفريغات النصية'}];
export async function generateMetadata({searchParams}:{searchParams:Promise<Query>}){const query=await searchParams;const base=publicMetadata('/lessons','الدروس العلمية');return Object.values(query).some(Boolean)?{...base,...noIndex}:base;}
export default async function Page({searchParams}:{searchParams:Promise<Query>}){const raw=await searchParams;const type=tabs.some(t=>t.value===raw.type)?raw.type!:'audio';return <Listing title="الدروس العلمية" kind={type} query={{...raw,type}} path="/lessons" switches={tabs}/>;}
