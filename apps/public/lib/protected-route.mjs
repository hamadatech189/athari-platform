// Public scholarly material is available anonymously; personal data remains protected.
const privatePages=new Set(['account','achievements','library','notifications']);
export function isAccountRoute(pathname){
 const segments=pathname.split('/').filter(Boolean);
 return segments.length===1&&privatePages.has(segments[0]);
}
