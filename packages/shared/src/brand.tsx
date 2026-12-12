import { SITE_NAME } from './index';
export function Brand() {
  return <span className="brand"><span className="brand-mark" aria-hidden="true"><svg width="32" height="32" viewBox="0 0 32 32" fill="none" stroke="currentColor" strokeWidth="1.4"><path d="M16 2 30 16 16 30 2 16Z"/><path d="M8 11q4-2 8 1 4-3 8-1v10q-4-2-8 1-4-3-8-1zM16 12v10"/></svg></span><span>{SITE_NAME}</span></span>;
}
