// Same-origin API client for the QABS portal.
// It never stores or returns session tokens; authentication remains in secure cookies.
const API_PREFIX = '/studio/api';
export class StudioApiError extends Error {
  constructor(message, status, payload) { super(message); this.name = 'StudioApiError'; this.status = status; this.payload = payload; }
}
export function createStudioApi({ fetchImpl = fetch, basePath = API_PREFIX, locationLike = typeof window !== 'undefined' ? window.location : null, allowedHosts = ['portal.qabs1.store', 'preview.qabs1.store', 'localhost', '127.0.0.1'] } = {}) {
  let csrfToken = null;
  async function request(path, { method = 'GET', body, headers = {} } = {}) {
    if (locationLike?.hostname && !allowedHosts.includes(locationLike.hostname)) { throw new Error('Studio API client is restricted to approved same-origin QABS hosts'); }
    const upperMethod = method.toUpperCase();
    const mutating = !['GET', 'HEAD', 'OPTIONS'].includes(upperMethod);
    const preSessionAuth = ['/auth/login', '/auth/register', '/auth/password/forgot', '/auth/password/reset'].includes(path);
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
    if (response.status === 401) csrfToken = null;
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
    login: credentials => { csrfToken = null; return request('/auth/login', { method: 'POST', body: credentials }); },
    register: details => { csrfToken = null; return request('/auth/register', { method: 'POST', body: details }); },
    requestPasswordReset: email => request('/auth/password/forgot', { method: 'POST', body: { email } }),
    resetPassword: ({ token, password }) => request('/auth/password/reset', { method: 'POST', body: { token, password } }),
    logout: async () => { const result = await request('/auth/logout', { method: 'POST', body: {} }); csrfToken = null; return result; },
    listRequests: () => request('/requests'),
    projectWorkspaces: () => request('/project-workspaces'),
    createProjectWorkspace: details => request('/project-workspaces', { method: 'POST', body: details }),
    projectCatalog: () => request('/project-catalog'),
    createWorkspaceStore: details => request('/workspace-stores', { method: 'POST', body: details }),
    getWorkspaceStore: storeId => {
      if (!storeId) throw new Error('store_id_required');
      return request(`/workspace-stores/${encodeURIComponent(storeId)}`);
    },
    updateWorkspaceStoreSetup: (storeId, details) => {
      if (!storeId) throw new Error('store_id_required');
      return request(`/workspace-stores/${encodeURIComponent(storeId)}/setup`, { method: 'PUT', body: details });
    },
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
    storeWorkspaceLinks: () => request('/store-workspace'),
    changeStoreWorkspaceLink: (projectId, action, details) => {
      if (!projectId) throw new Error('project_id_required');
      if (!['link', 'unlink'].includes(action)) throw new Error('invalid_link_action');
      return request(`/store-workspace/${encodeURIComponent(projectId)}/${action}`, { method: 'POST', body: details });
    },
    listStoreDrafts: () => request('/store-drafts'),
    createRequest: details => request('/requests', { method: 'POST', body: details }),
    listFormationDocuments: (formationId) => {
      const params = new URLSearchParams();
      if (formationId) params.set('request', formationId);
      return request(`/formation-documents${params.size ? `?${params.toString()}` : ''}`);
    },
    submitFormationSelection: details => request('/formation-selections', { method: 'POST', body: details }),
    listServiceCatalog: () => request('/services/catalog'),
    listServiceRequests: (page = 1) => request(`/services/requests?page=${encodeURIComponent(page)}`),
    createServiceRequest: details => request('/services/requests', { method: 'POST', body: details }),
    getServiceRequest: requestId => {
      if (!requestId) throw new Error('request_id_required');
      return request(`/services/requests/${encodeURIComponent(requestId)}`);
    },
    sendServiceMessage: (requestId, details) => {
      if (!requestId) throw new Error('request_id_required');
      return request(`/services/requests/${encodeURIComponent(requestId)}/messages`, { method: 'POST', body: details });
    },
    updateServiceRequest: (requestId, details) => {
      if (!requestId) throw new Error('request_id_required');
      return request(`/services/requests/${encodeURIComponent(requestId)}`, { method: 'PUT', body: details });
    },
    submitServiceRequest: (requestId, revision) => {
      if (!requestId) throw new Error('request_id_required');
      return request(`/services/requests/${encodeURIComponent(requestId)}/submit`, { method: 'POST', body: { revision, confirm: true } });
    },
    issueServiceQuote: (requestId, details) => {
      if (!requestId) throw new Error('request_id_required');
      return request(`/services/requests/${encodeURIComponent(requestId)}/quote`, { method: 'POST', body: details });
    },
    acceptServiceQuote: (requestId, revision) => {
      if (!requestId) throw new Error('request_id_required');
      return request(`/services/requests/${encodeURIComponent(requestId)}/accept-quote`, { method: 'POST', body: { revision, confirm: true } });
    },
    deliverServiceRequest: (requestId, revision, delivery) => {
      if (!requestId) throw new Error('request_id_required');
      return request(`/services/requests/${encodeURIComponent(requestId)}/delivery`, { method: 'POST', body: { revision, delivery } });
    },
    acceptServiceDelivery: (requestId, revision) => {
      if (!requestId) throw new Error('request_id_required');
      return request(`/services/requests/${encodeURIComponent(requestId)}/accept`, { method: 'POST', body: { revision, confirm: true } });
    },
    requestServiceRevision: (requestId, revision, reason) => {
      if (!requestId) throw new Error('request_id_required');
      return request(`/services/requests/${encodeURIComponent(requestId)}/revision`, { method: 'POST', body: { revision, reason } });
    },
    listServiceExecution: (page = 1) => request(`/services/execution?page=${encodeURIComponent(page)}`),
    transitionServiceRequest: (requestId, details) => {
      if (!requestId) throw new Error('request_id_required');
      return request(`/services/requests/${encodeURIComponent(requestId)}/status`, { method: 'POST', body: details });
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
