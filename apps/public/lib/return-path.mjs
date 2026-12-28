// Only origin-relative, browser-safe navigation targets are allowed.
export function safeReturnPath(value, fallback = '/account') {
  if (typeof value !== 'string' || value.length > 2048 ||
      !value.startsWith('/') || value.startsWith('//') ||
      /[\\\u0000-\u0020\u007f]/.test(value)) return fallback;
  try {
    // Reject encoded path separators only at the start and encoded control/backslash anywhere.
    const pathname = value.split(/[?#]/, 1)[0];
    const decoded = decodeURIComponent(pathname);
    if (decoded.startsWith('//') || /[\\\u0000-\u001f\u007f]/.test(decoded)) return fallback;
    const base = new URL('https://athari.invalid');
    const target = new URL(value, base);
    if (target.origin !== base.origin || target.username || target.password ||
        target.pathname.startsWith('//')) return fallback;
    return target.pathname + target.search + target.hash;
  } catch {
    return fallback;
  }
}
