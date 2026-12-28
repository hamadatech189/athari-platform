// Keep the middleware allowlist in sync with the account-required public routes.
// Unknown route shapes continue to the App Router for the normal 404.
const sections=new Set(['audio','video','books','transcripts','articles','series','clips','fatwas']);
const privatePages=new Set(['account','achievements','library','notifications','search']);
export function isAccountRoute(pathname){
  const segments=pathname.split('/').filter(Boolean);
  if(segments.length===1)return privatePages.has(segments[0])||sections.has(segments[0]);
  if(segments.length===2)return sections.has(segments[0]);
  return segments.length===3&&segments[0]==='series'&&/^\d{1,8}$/.test(segments[2]);
}
