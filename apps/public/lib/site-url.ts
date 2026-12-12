export function siteUrl(path: string): URL {
 const configured = process.env.NEXT_PUBLIC_SITE_URL;
 const base = configured || (process.env.NODE_ENV === 'development' ? 'http://localhost:3000' : '');
 if (!base) throw new Error('NEXT_PUBLIC_SITE_URL is required');
 const origin = new URL(base);
 if (!['http:', 'https:'].includes(origin.protocol) || origin.username || origin.password || origin.pathname !== '/' || origin.search || origin.hash) throw new Error('NEXT_PUBLIC_SITE_URL must be an HTTP(S) origin');
 if (!path.startsWith('/') || path.startsWith('//') || path.includes('\\')) throw new Error('Invalid local path');
 const target = new URL(path, origin);
 if (target.origin !== origin.origin) throw new Error('Invalid local origin');
 return target;
}
