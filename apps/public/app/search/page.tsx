import {Listing} from '../archive-ui';
import type {Query} from '../../lib/archive';
export default async function Page({searchParams}:{searchParams:Promise<Query>}){return <Listing title="البحث في التراث" kind={null} query={await searchParams} path="/search"/>;}
