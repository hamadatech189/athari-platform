import Image from 'next/image';
import {ScholarPortrait} from '../scholar-portrait';
import {publicMetadata} from '../../lib/seo';
import {scholarProfileArt,SCHOLAR_SECTIONS} from '../../lib/identity';
import {Header,Footer} from '../site-chrome';
export async function generateMetadata(){const p=await scholarProfileArt();return publicMetadata('/about','التعريف بالشيخ',p.short_bio||p.name);}
function Inline({text}:{text:string}){return <>{text.split(/(\[[^\]\n]+\]\(https?:\/\/[^\s)]+\))/).map((part,i)=>{const match=part.match(/^\[([^\]]+)\]\((https?:\/\/[^\s)]+)\)$/);if(!match)return part;try{const url=new URL(match[2]);if(url.protocol!=='https:'||url.username||url.password)return part;return <a key={i} href={url.href} rel="noopener noreferrer" target="_blank">{match[1]}</a>;}catch{return part;}})}</>;}
function Biography({text}:{text:string}){return <>{text.split(/\n\s*\n/).filter(Boolean).map((part,i)=>{const lines=part.split('\n');if(lines.every(line=>line.startsWith('- ')))return <ul key={i}>{lines.map((line,j)=><li key={j}><Inline text={line.slice(2)}/></li>)}</ul>;if(part.startsWith('## '))return <h3 key={i}>{part.slice(3)}</h3>;if(part.startsWith('> '))return <blockquote key={i}>{part.replace(/^> /gm,'')}</blockquote>;return <p key={i} style={{whiteSpace:'pre-line',lineHeight:2}}><Inline text={part}/></p>})}</>;}
export default async function About(){
 const p=await scholarProfileArt();
 return <><Header/><main id="main" className="shell section-block royal-inner-page"><article className="panel royal-scholar-page"><span className="eyebrow">التعريف بالشيخ</span><div className="scholar-about-header">
 <div className="scholar-about-portrait"><ScholarPortrait src={p.portrait} alt={p.name} priority className="heritage-about-image" sizes="(max-width:760px) 78vw, 320px"/></div>
 <div><h1>{p.name}</h1>{p.title&&<p>{p.title}</p>}{p.short_bio&&<Biography text={p.short_bio}/>}</div>
 </div>{p.biography&&<section><h2>السيرة العلمية</h2><Biography text={p.biography}/></section>}
 {Object.entries(SCHOLAR_SECTIONS).map(([key,label])=>p.sections[key]&&<section key={key}><h2>{label}</h2><Biography text={p.sections[key]}/></section>)}
 {!p.biography&&!p.short_bio&&!Object.values(p.sections).some(Boolean)&&<p className="muted">ستُضاف السيرة العلمية بعد اعتماد بياناتها الموثقة.</p>}
 {p.images.length>0&&<section><h2>صور ومواد تعريفية</h2><div className="scholar-gallery">{p.images.map((img,i)=>img&&<Image key={i} src={img.url} alt={`صورة تعريفية ${i+1}`} width={320} height={240} unoptimized/>)}</div></section>}
 {p.attachments.length>0&&<section><h2>وثائق ومرفقات</h2>{p.attachments.map((doc,i)=>doc&&<p key={i}><a href={doc.url} target="_blank" rel="noopener noreferrer">فتح المرفق PDF ({i+1})</a></p>)}</section>}
 </article></main><Footer/></>;
}
