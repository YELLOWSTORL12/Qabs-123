const SAFE_METHODS = new Set(['GET', 'HEAD', 'OPTIONS']);

/**
 * Same-origin policy for application routes that use cookie authentication.
 * Safe reads do not need an Origin/Referer header. Every state-changing request
 * must provide an exact same-origin Origin, or (when Origin is absent) a
 * same-origin Referer. Missing, malformed, opaque, and cross-origin values fail closed.
 */
export function isSameOriginRequest(request) {
  if (SAFE_METHODS.has(String(request.method || 'GET').toUpperCase())) return true;

  const expectedOrigin = new URL(request.url).origin;
  const origin = request.headers.get('origin');
  if (origin !== null) return origin === expectedOrigin;

  const referer = request.headers.get('referer');
  if (!referer) return false;
  try {
    return new URL(referer).origin === expectedOrigin;
  } catch {
    return false;
  }
}
