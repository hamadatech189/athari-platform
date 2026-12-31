const zone='Africa/Cairo';
const formatter=new Intl.DateTimeFormat('en-GB',{timeZone:zone,year:'numeric',month:'2-digit',day:'2-digit',hour:'2-digit',minute:'2-digit',hourCycle:'h23'});
export function cairoInput(value){
 if(!value)return '';
 const date=new Date(value);if(!Number.isFinite(date.getTime()))return '';
 const p=Object.fromEntries(formatter.formatToParts(date).map(x=>[x.type,x.value]));
 return `${p.year}-${p.month}-${p.day}T${p.hour}:${p.minute}`;
}
// Reject nonexistent/ambiguous local clock times rather than silently shift.
export function cairoToUtc(value){
 if(!value)return null;
 if(!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(value))return undefined;
 const guess=Date.parse(value+'Z');if(!Number.isFinite(guess))return undefined;
 const matches=[-180,-120,-60,0,60,120,180,240].map(offset=>guess+offset*60000).filter(x=>cairoInput(x)===value);
 return matches.length===1?new Date(matches[0]).toISOString():undefined;
}
export function cairoDisplay(value){if(!value)return '—';const d=new Date(value);return Number.isFinite(d.getTime())?d.toLocaleString('ar-EG',{timeZone:zone,dateStyle:'medium',timeStyle:'short'}):'—';}
