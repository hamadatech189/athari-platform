import {noIndex} from '../../lib/seo';
export const metadata=noIndex;
import {Listing} from '../archive-ui';
import {type Query} from '../../lib/archive';
const tabs=[{value:'',label:'كل المواد'},{value:'book',label:'الكتب'},{value:'audio',label:'الصوتيات'},{value:'video',label:'المرئيات'},{value:'series',label:'السلاسل'},{value:'transcript',label:'التفريغات'},{value:'clip',label:'المقاطع'},{value:'article',label:'الفوائد المكتوبة'},{value:'fatwa',label:'الفتاوى'},{value:'course',label:'الدورات العلمية'}];
export default async function Page({searchParams}:{searchParams:Promise<Query>}){const raw=await searchParams;const type=tabs.some(t=>t.value===raw.type)?raw.type??'':'';return <Listing title="البحث في التراث" kind={type||null} query={{...raw,type}} path="/search" switches={tabs}/>;}
