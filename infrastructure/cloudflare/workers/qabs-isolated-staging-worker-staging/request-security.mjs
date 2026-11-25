const SAFE_METHODS = new Set(['GET', 'HEAD', 'OPTIONS']);

// Cookie-authenticated writes must carry the exact request Origin. Safe reads
// remain usable by browsers that omit Origin on same-origin GET requests.
export function isSameOriginMutation(request) {
  if (SAFE_METHODS.has(request.method.toUpperCase())) return true;
  const origin = request.headers.get('origin');
  return Boolean(origin) && origin === new URL(request.url).origin;
}
