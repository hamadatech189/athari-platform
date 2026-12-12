import {siteUrl} from './site-url';
export function fatwaArticle(input:{id:string;question:string;answer:string;summary?:string|null;published?:string|null;author?:string|null}){
 const node:Record<string,unknown>={'@context':'https://schema.org','@type':'Article',headline:input.question,articleBody:input.answer,inLanguage:'ar',description:(input.summary?.trim()||input.answer).replace(/\s+/g,' ').slice(0,220)};
 try{node.mainEntityOfPage=siteUrl('/fatwas/~'+input.id).href;}catch{}
 if(input.published)node.datePublished=input.published;
 if(input.author?.trim())node.author={'@type':'Person',name:input.author};
 return JSON.stringify(node).replace(/</g,'\\u003c');
}
