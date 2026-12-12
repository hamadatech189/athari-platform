import {ContentList} from '../content-list';
export default async function Page({searchParams}:{searchParams:Promise<Record<string,string|string[]|undefined>>}){return <ContentList params={await searchParams}/>;}
