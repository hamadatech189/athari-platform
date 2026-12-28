// Public scholarly material is available anonymously; personal data remains protected.
const privatePages=new Set(['account','achievements','library','notifications']);
export function isAccountRoute(pathname){
 const segments=pathname.split('/').filter(Boolean);
 return (segments.length===1&&privatePages.has(segments[0]))||(segments[0]==='account'&&['courses','assessments','certificates'].includes(segments[1])&&segments.length>=2&&segments.length<=3)||(segments[0]==='courses'&&segments[2]==='learn'&&segments.length>=3&&segments.length<=4);
}
