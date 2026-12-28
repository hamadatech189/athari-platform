import {noIndex} from '../../lib/seo';
export const metadata=noIndex;
import {Listing} from '../archive-ui';
import {archivePathWithQuery,type Query} from '../../lib/archive';
import {requireAccount} from '../../lib/require-account';
export default async function Page({searchParams}:{searchParams:Promise<Query>}){const query=await searchParams;await requireAccount(archivePathWithQuery('/search',query));return <Listing title="البحث في التراث" kind={null} query={query} path="/search"/>;}
