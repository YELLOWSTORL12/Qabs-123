/** Read-only routing model of the existing preview Worker; not a deployable Worker. */
export function classifyPreviewRequest(pathname, method) {
  if (pathname === '/partnerships' || pathname.startsWith('/partnerships/')) return 'partnerships-redirect';
  if (pathname.startsWith('/api/') || pathname === '/health' || pathname === '/diagnostic') return 'existing-api';
  if (method !== 'GET' && method !== 'HEAD') return 'method-not-allowed';
  return 'existing-frontend';
}

/** Both services claim this path. Never choose a service without a new explicit contract. */
export function hasRequestsContractCollision(pathname) {
  return pathname === '/api/requests';
}
