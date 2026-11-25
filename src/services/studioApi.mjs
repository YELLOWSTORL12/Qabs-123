// Same-origin API client for the QABS portal.
// It never stores or returns session tokens; authentication remains in secure cookies.
const API_PREFIX = '/studio/api';
const STORE_API_PREFIX = '/platform';
export class StudioApiError extends Error {
  constructor(message, status, payload) { super(message); this.name = 'StudioApiError'; this.status = status; this.payload = payload; }
}
export function createStudioApi({ fetchImpl = fetch, basePath = API_PREFIX, locationLike = typeof window !== 'undefined' ? window.location : null, allowedHosts = ['portal.qabs1.store', 'staging.qabs1.store', 'preview.qabs1.store', 'qabs-pr164-frontend-preview.pages.dev', 'feature-stores-create-config.qabs-pr164-frontend-preview.pages.dev', 'localhost', '127.0.0.1'] } = {}) {
  let csrfToken = null;
  let csrfBootstrap = null;
  async function ensureCsrf() {
    if (csrfToken) return csrfToken;
    if (!csrfBootstrap) csrfBootstrap = (async () => {
      const response = await fetchImpl(`${basePath}/auth/csrf`, { method: 'GET', credentials: 'same-origin', redirect: 'error', headers: { Accept: 'application/json' } });
      const payload = (response.headers?.get?.('content-type') || '').includes('application/json') ? await response.json() : null;
      if (!response.ok || typeof payload?.csrfToken !== 'string') throw new StudioApiError(payload?.error || 'Studio CSRF bootstrap failed', response.status, payload);
      csrfToken = payload.csrfToken;
      return csrfToken;
    })().finally(() => { csrfBootstrap = null; });
    return csrfBootstrap;
  }
  const callWorker = async (path, options = {}) => request(path, options);
  async function request(path, { method = 'GET', body, headers = {} } = {}) {
    if (locationLike?.hostname && !allowedHosts.includes(locationLike.hostname)) { throw new Error('Studio API client is restricted to approved same-origin QABS hosts'); }
    const upperMethod = method.toUpperCase();
    const mutating = !['GET', 'HEAD', 'OPTIONS'].includes(upperMethod);
    const preSessionAuth = false;
    const requestHeaders = new Headers({ Accept: 'application/json', ...headers });
    if (body !== undefined) requestHeaders.set('Content-Type', 'application/json');
    if (mutating && !preSessionAuth) {
      await ensureCsrf();
      requestHeaders.set('X-CSRF-Token', csrfToken);
    }
    const workerPath = path === '/auth/register' ? '/auth/signup' : path;
    const response = await fetchImpl(`${basePath}${workerPath}`, {
      method: upperMethod, credentials: 'same-origin', redirect: 'error',
      headers: requestHeaders,
      ...(body === undefined ? {} : { body: JSON.stringify(body) }),
    });
    const contentType = response.headers?.get?.('content-type') || '';
    const payload = contentType.includes('application/json') ? await response.json() : null;
    if (response.status === 401) csrfToken = null;
    if (!response.ok) {
      throw new StudioApiError(payload?.message || payload?.error || `Studio API request failed (${response.status})`, response.status, payload);
    }
    return payload;
  }
  async function me() {
    const payload = await request('/auth/me');
    return payload?.user ?? payload;
  }
  return Object.freeze({
    config: () => request('/config'),
    listPlatformStores: () => callWorker(`${STORE_API_PREFIX}/stores`),
    getPlatformStore: id => { if (!id) throw new Error('store_id_required'); return callWorker(`${STORE_API_PREFIX}/stores/${encodeURIComponent(id)}`); },
    createPlatformStore: details => callWorker(`${STORE_API_PREFIX}/stores`, { method: 'POST', body: details }),
    me,
    login: async credentials => { try { return await callWorker('/auth/login', { method: 'POST', body: credentials }); } finally { csrfToken = null; } },
    register: async details => { try { return await callWorker('/auth/signup', { method: 'POST', body: details }); } finally { csrfToken = null; } },
    requestPasswordReset: email => request('/auth/password/forgot', { method: 'POST', body: { email } }),
    resetPassword: ({ token, password }) => request('/auth/password/reset', { method: 'POST', body: { token, password } }),
    logout: async () => { const result = await callWorker('/auth/logout', { method: 'POST', body: {} }); csrfToken = null; return result; },
    listRequests: () => request('/requests'),
    projectWorkspaces: () => request('/project-workspaces'),
    projectCatalog: () => request('/project-catalog'),
    createProjectWorkspace: details => request('/project-workspaces', { method: 'POST', body: details }),
    listStoreOptions: () => request('/workspace-store-options'),
    workspaceStores: (workspaceId, filters = {}) => {
      if (!workspaceId) throw new Error('workspace_id_required');
      const params = new URLSearchParams({ workspace_id: workspaceId });
      for (const key of ['status', 'lifecycle', 'kind', 'q', 'offset']) {
        const value = filters[key];
        if (value !== undefined && value !== '') params.set(key, String(value));
      }
      return request(`/workspace-stores?${params.toString()}`);
    },
    createWorkspaceStore: details => request('/workspace-stores', { method: 'POST', body: details }),
    listStoreDrafts: () => request('/store-drafts'),
    createRequest: details => request('/requests', { method: 'POST', body: details }),
    listFormationDocuments: (formationId) => {
      const params = new URLSearchParams();
      if (formationId) params.set('request', formationId);
      return request(`/formation-documents${params.size ? `?${params.toString()}` : ''}`);
    },
    submitFormationSelection: details => request('/formation-selections', { method: 'POST', body: details }),
    listServiceCatalog: () => request('/services/catalog'),
    listServiceRequests: (filters = {}) => {
      const params = new URLSearchParams();
      for (const key of ['service', 'status', 'page', 'workspace_id']) {
        const value = filters[key];
        if (value !== undefined && value !== '') params.set(key, String(value));
      }
      const query = params.toString();
      return request(`/services/requests${query ? `?${query}` : ''}`);
    },
    createServiceRequest: details => request('/services/requests', { method: 'POST', body: details }),
    updateServiceRequest: (requestId, details) => {
      if (!requestId) throw new Error('request_id_required');
      return request(`/services/requests/${encodeURIComponent(requestId)}`, { method: 'PUT', body: details });
    },
    submitServiceRequest: (requestId, revision) => {
      if (!requestId) throw new Error('request_id_required');
      if (!Number.isSafeInteger(revision) || revision < 0) throw new Error('request_revision_required');
      return request(`/services/requests/${encodeURIComponent(requestId)}/submit`, {
        method: 'POST',
        body: { revision, confirm: true }
      });
    },
    // The deployed worker exposes an unfiltered admin queue and status transitions
    // on the owner-scoped request resource; do not advertise unsupported filters/routes.
    listAdminRequests: () => request('/admin/requests'),
    updateRequestStatus: (requestId, details) => {
      if (!requestId) throw new Error('request_id_required');
      return request(`/requests/${encodeURIComponent(requestId)}/status`, { method: 'POST', body: details });
    },
    createStoreDraft: details => request('/store-drafts', { method: 'POST', body: details }),
  });
}
