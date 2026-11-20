// Same-origin client for the QABS Studio preview API.
// Intentionally not wired into AppContext until authenticated E2E and tenant-isolation
// tests exist. It never stores or returns session tokens.
const API_PREFIX = '/studio/api';
export class StudioApiError extends Error {
  constructor(message, status, payload) { super(message); this.name = 'StudioApiError'; this.status = status; this.payload = payload; }
}
export function createStudioApi({ fetchImpl = fetch, basePath = API_PREFIX } = {}) {
  let csrfToken = null;
  async function request(path, { method = 'GET', body, headers = {} } = {}) {
    const upperMethod = method.toUpperCase();
    const mutating = !['GET', 'HEAD', 'OPTIONS'].includes(upperMethod);\n    const preSessionAuth = path === '/auth/login' || path === '/auth/register';
    const requestHeaders = new Headers({ Accept: 'application/json', ...headers });
    if (body !== undefined) requestHeaders.set('Content-Type', 'application/json');
    if (mutating && !preSessionAuth) {
      if (!csrfToken) await me();
      if (!csrfToken) throw new Error('Studio CSRF token unavailable; mutation blocked');
      requestHeaders.set('X-CSRF-Token', csrfToken);
    }
    const response = await fetchImpl(`${basePath}${path}`, {
      method: upperMethod, credentials: 'same-origin', redirect: 'error',
      headers: requestHeaders,
      ...(body === undefined ? {} : { body: JSON.stringify(body) }),
    });
    const contentType = response.headers?.get?.('content-type') || '';
    const payload = contentType.includes('application/json') ? await response.json() : null;
    if (!response.ok) {
      throw new StudioApiError(payload?.message || payload?.error || `Studio API request failed (${response.status})`, response.status, payload);
    }
    return payload;
  }
  async function me() {
    const payload = await request('/me');
    csrfToken = payload?.csrfToken || payload?.csrf_token || payload?.csrf || null;
    return payload;
  }
  return Object.freeze({
    config: () => request('/config'),
    me,
    login: credentials => request('/auth/login', { method: 'POST', body: credentials }),
    register: details => request('/auth/register', { method: 'POST', body: details }),
    logout: () => request('/auth/logout', { method: 'POST', body: {} }),
    listRequests: () => request('/requests'),
    listStores: () => request('/workspace-stores'),
    listStoreOptions: () => request('/workspace-store-options'),
    createRequest: details => request('/requests', { method: 'POST', body: details }),
    createStoreDraft: details => request('/store-drafts', { method: 'POST', body: details }),
  });
}
