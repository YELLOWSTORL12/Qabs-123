// Same-origin API client for the QABS portal.
// It never stores or returns session tokens; authentication remains in secure cookies.
const API_PREFIX = '/studio/api';
// Map only explicit server roles to elevated client capabilities. Unknown roles fail closed.
export const SERVER_ROLE_KEYS = Object.freeze([
  'owner',
  'admin',
  'staff',
  'customer',
  'partner',
  'store_owner',
  'store_staff'
]);

// Preserve the server's canonical role at the UI boundary. Never promote a
// merchant/store role to staff/admin, and reject unapproved role strings.
export function mapServerRole(role) {
  switch (role) {
    case 'owner': return 'super_admin';
    case 'admin': return 'admin';
    case 'staff': return 'staff';
    // The active qabs-digital-portal-staging D1 schema still emits `client`.
    // Treat it as the customer UI role only; it grants no staff/admin permissions.
    case 'client': return 'customer';
    case 'customer': return 'customer';
    case 'partner': return 'partner';
    case 'store_owner': return 'store_owner';
    case 'store_staff': return 'store_staff';
    default: return null;
  }
}

export class StudioApiError extends Error {
  constructor(message, status, payload) { super(message); this.name = 'StudioApiError'; this.status = status; this.payload = payload; }
}
export function createStudioApi({ fetchImpl = fetch, basePath = API_PREFIX, locationLike = typeof window !== 'undefined' ? window.location : null, allowedHosts = ['portal.qabs1.store', 'preview.qabs1.store', 'localhost', '127.0.0.1'] } = {}) {
  let csrfToken = null;
  async function request(path, { method = 'GET', body, headers = {} } = {}) {
    const hostname = String(locationLike?.hostname || '').toLowerCase();
    const approvedPagesPreview = hostname === 'qabs-portal-preview.pages.dev' || hostname.endsWith('.qabs-portal-preview.pages.dev');
    if (hostname && !allowedHosts.includes(hostname) && !approvedPagesPreview) { throw new Error('Studio API client is restricted to approved same-origin QABS hosts'); }
    const upperMethod = method.toUpperCase();
    const mutating = !['GET', 'HEAD', 'OPTIONS'].includes(upperMethod);
    const preSessionAuth = ['/auth/login', '/auth/register', '/auth/verify-email', '/auth/password/forgot', '/auth/password/reset'].includes(path);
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
    verifyEmail: token => request('/auth/verify-email', { method: 'POST', body: { token } }),
    requestPasswordReset: email => request('/auth/password/forgot', { method: 'POST', body: { email } }),
    resetPassword: ({ token, password }) => request('/auth/password/reset', { method: 'POST', body: { token, password } }),
    logout: async () => { const result = await request('/auth/logout', { method: 'POST', body: {} }); csrfToken = null; return result; },
    listRequests: () => request('/requests'),
    projectWorkspaces: () => request('/project-workspaces'),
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
    listStoreDrafts: () => request('/store-drafts'),
    createRequest: details => request('/requests', { method: 'POST', body: details }),
    listFormationDocuments: (formationId) => {
      const params = new URLSearchParams();
      if (formationId) params.set('request', formationId);
      return request(`/formation-documents${params.size ? `?${params.toString()}` : ''}`);
    },
    submitFormationSelection: details => request('/formation-selections', { method: 'POST', body: details }),
    listServiceCatalog: () => request('/services/catalog'),
    // The deployed worker exposes an unfiltered admin queue and status transitions
    // on the owner-scoped request resource; do not advertise unsupported filters/routes.
    listAdminRequests: () => request('/admin/requests'),
    updateRequestStatus: (requestId, details) => {
      if (!requestId) throw new Error('request_id_required');
      return request(`/requests/${encodeURIComponent(requestId)}/status`, { method: 'POST', body: details });
    },
    createStoreDraft: details => {
      const name = typeof details?.name === 'string' ? details.name.trim() : '';
      if (name.length < 2 || name.length > 100) throw new Error('store_name_invalid');
      const templateKey = details?.templateKey || 'classic-store';
      const supportedTemplateKeys = new Set([
        'classic-store', 'qabs-fashion', 'qabs-furniture', 'qabs-sports',
        'classified-market', 'digital-store', 'booking-store'
      ]);
      if (!supportedTemplateKeys.has(templateKey)) throw new Error('store_template_invalid');
      const attemptId = details?.attemptId || globalThis.crypto?.randomUUID?.();
      if (typeof attemptId !== 'string' || !/^[a-f0-9-]{36}$/i.test(attemptId)) {
        throw new Error('store_attempt_id_invalid');
      }
      // The Worker requires an idempotency attempt and a server-supported template key.
      // It returns the draft ID at the top level; slug is a UI-only draft placeholder.
      return request('/store-drafts', {
        method: 'POST',
        body: { name, template_key: templateKey, attempt_id: attemptId }
      });
    },
    updateStoreDraft: (storeId, details) => {
      if (!storeId) throw new Error('store_id_required');
      return request(`/store-drafts/${encodeURIComponent(storeId)}`, { method: 'PATCH', body: details });
    },
    listAdminStoreReviews: () => request('/admin/store-reviews'),
    reviewStoreDraft: (storeId, details) => {
      if (!storeId) throw new Error('store_id_required');
      return request(`/admin/store-drafts/${encodeURIComponent(storeId)}/review`, { method: 'POST', body: details });
    },
    submitStoreDraft: storeId => {
      if (!storeId) throw new Error('store_id_required');
      return request(`/store-drafts/${encodeURIComponent(storeId)}/submit`, { method: 'POST', body: {} });
    },
    // Persist the supported storefront editor contract through the authenticated
    // Studio gateway. This is draft content only; it never publishes a store.
    getStoreContent: storeId => {
      if (!storeId) throw new Error('store_id_required');
      return request(`/store-content/${encodeURIComponent(storeId)}`);
    },
    saveStoreContent: (storeId, { revision, config }) => {
      if (!storeId) throw new Error('store_id_required');
      if (!Number.isSafeInteger(revision) || revision < 0) throw new Error('invalid_store_content_revision');
      if (!config || typeof config !== 'object' || Array.isArray(config)) throw new Error('invalid_store_content_config');
      return request(`/store-content/${encodeURIComponent(storeId)}`, { method: 'PUT', body: { revision, config } });
    },
  });
}
