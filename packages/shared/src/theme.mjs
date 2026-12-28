// The single default contract mirrored by the visual theme seed and the CSS raw palette.
export const defaultVisualTheme=Object.freeze({
 primary:'#111C32',accent:'#C5A66A',surface:'#FFFFFF',background:'#F5F2EA',
 text:'#242B35',muted:'#7B8490',font:'system',radius:'rounded',announcement_style:'card'
});
const isHex=v=>typeof v==='string'&&/^#[0-9a-fA-F]{6}$/.test(v);
const channel=n=>{const v=n/255;return v<=.04045?v/12.92:((v+.055)/1.055)**2.4;};
const luminance=hex=>.2126*channel(parseInt(hex.slice(1,3),16))+.7152*channel(parseInt(hex.slice(3,5),16))+.0722*channel(parseInt(hex.slice(5,7),16));
export function contrastRatio(a,b){if(!isHex(a)||!isHex(b))return 0;const x=luminance(a),y=luminance(b);return (Math.max(x,y)+.05)/(Math.min(x,y)+.05);}
export function readableText(preferred,background){
 if(contrastRatio(preferred,background)>=4.5)return preferred;
 return contrastRatio('#111C32',background)>=contrastRatio('#FFFFFF',background)?'#111C32':'#FFFFFF';
}
export function parseVisualTheme(input){
 const v=input&&typeof input==='object'?input:{};
 const colors=Object.fromEntries(['primary','accent','surface','background','text','muted'].map(k=>[k,isHex(v[k])?v[k]:defaultVisualTheme[k]]));
 return {...colors,font:v.font==='serif'?'serif':'system',radius:v.radius==='soft'||v.radius==='sharp'?v.radius:'rounded',announcement_style:v.announcement_style==='bar'||v.announcement_style==='minimal'?v.announcement_style:'card'};
}
export function lightThemeStyles(theme){
 const safeText=readableText(theme.text,theme.surface);
 const muted=contrastRatio(theme.muted,theme.surface)>=4.5?theme.muted:readableText('#606A78',theme.surface);
 return {
 '--site-light-primary':theme.primary,'--site-light-gold':theme.accent,
 '--site-light-surface':theme.surface,'--site-light-bg':theme.background,
 '--site-light-text':safeText,'--site-light-muted':muted,
 '--site-light-action-text':readableText('#FFFFFF',theme.primary),
 '--radius':theme.radius==='sharp'?'8px':theme.radius==='soft'?'24px':'16px'
 };
}
