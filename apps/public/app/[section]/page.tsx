import {publicMetadata,noIndex} from '../../lib/seo';
import {notFound} from 'next/navigation';
import {sections,validSection,archivePathWithQuery,type Query} from '../../lib/archive';
import {Listing} from '../archive-ui';
import {requireAccount} from '../../lib/require-account';
export default async function Page({params,searchParams}:{params:Promise<{section:string}>;searchParams:Promise<Query>}){const {section}=await params;if(!validSection(section))notFound();const query=await searchParams;await requireAccount(archivePathWithQuery(`/${section}`,query));return <Listing title={sections[section].title} kind={sections[section].kind} query={query} path={`/${section}`}/>;}

export async function generateMetadata({params,searchParams}:{params:Promise<{section:string}>;searchParams:Promise<Query>}){const {section}=await params;const query=await searchParams;if(!validSection(section))return noIndex;const m=publicMetadata(`/${section}`,sections[section].title,`تصفح ${sections[section].title} من تراث الشيخ إمام بن علي الأثري.`);return Object.values(query).some(Boolean)?{...m,...noIndex}:m;}
