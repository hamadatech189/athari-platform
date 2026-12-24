import {noIndex} from '../../lib/seo';
export const metadata=noIndex;
import {Listing} from '../archive-ui';
import type {Query} from '../../lib/archive';
import {requireAccount} from '../../lib/require-account';
export default async function Page({searchParams}:{searchParams:Promise<Query>}){await requireAccount('/search');return <Listing title="البحث في التراث" kind={null} query={await searchParams} path="/search"/>;}
