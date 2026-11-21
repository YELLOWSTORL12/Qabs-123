// Defense in depth for same-origin browser APIs.
// Unsafe methods require an exact Origin and, when supplied by the browser,
// Fetch Metadata must identify the request as same-origin. Session cookies
// remain Secure, HttpOnly, and SameSite=Lax in auth.mjs.
const SAFE_METHODS = new Set(['GET', 'HEAD', 'OPTIONS']);

export function isSameOriginRequest(request) {
  const method = String(request.method || 'GET').toUpperCase();
  if (SAFE_METHODS.has(method)) return true;

  const origin = request.headers.get('origin');
  if (!origin || origin !== new URL(request.url).origin) return false;

  const fetchSite = request.headers.get('sec-fetch-site');
  return !fetchSite || fetchSite === 'same-origin';
}
