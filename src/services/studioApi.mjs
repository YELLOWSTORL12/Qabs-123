// Same-origin API client for the QABS portal.
// It never stores or returns session tokens; authentication remains in secure cookies.
const API_PREFIX = '/studio/api';
export class StudioApiError extends Error {
  constructor(message, status, payload) { super(message); this.name = 'StudioApiError'; this.status = status; this.payload = payload; }
}
export function createStudioApi({ fetchImpl = fetch, basePath = API_PREFIX, locationLike = typeof window !== 'undefined' ? window.location : null, allowedHosts = ['portal.qabs1.store', 'qabs-portal-ui-preview-20261204.httpsstagingqabs1store.workers.dev', 'localhost', '127.0.0.1'] } = {}) {
  let csrfToken = null;
  async function request(path, { method = 'GET', body, headers = {} } = {}) {
    if (locationLike?.hostname && !allowedHosts.includes(locationLike.hostname)) throw new Error('Studio API client is restricted to approved same-origin QABS hosts');
    const upperMethod = method.toUpperCase();
    const mutating = !['GET', 'HEAD', 'OPTIONS'].includes(upperMethod);
    const preSessionAuth = ['/auth/login', '/auth/register', '/auth/password/forgot', '/auth/password/reset', '/auth/email/verify', '/auth/email/resend'].includes(path);
    const requestHeaders = new Headers({ Accept: 'application/json', ...headers });
    if (body !== undefined) requestHeaders.set('Content-Type', 'application/json');
    if (mutating && !preSessionAuth) {
      if (!csrfToken) await me();
      if (!csrfToken) throw new Error('Studio CSRF token unavailable; mutation blocked');
      requestHeaders.set('X-CSRF-Token', csrfToken);
    }
    const response = await fetchImpl(`${basePath}${path}`, { method: upperMethod, credentials: 'same-origin', redirect: 'error', headers: requestHeaders, ...(body === undefined ? {} : { body: JSON.stringify(body) }) });
    const contentType = response.headers?.get?.('content-type') || '';
    const payload = contentType.includes('application/json') ? await response.json() : null;
    if (response.status === 401) csrfToken = null;
    if (!response.ok) throw new StudioApiError(payload?.message || payload?.error || `Studio API request failed (${response.status})`, response.status, payload);
    return payload;
  }
  async function me() { const payload = await request('/me'); csrfToken = payload?.csrfToken || payload?.csrf_token || payload?.csrf || null; return payload; }
  return Object.freeze({
    config: () => request('/config'), me,
    login: credentials => { csrfToken = null; return request('/auth/login', { method: 'POST', body: credentials }); },
    register: details => { csrfToken = null; return request('/auth/register', { method: 'POST', body: details }); },
    requestPasswordReset: email => request('/auth/password/forgot', { method: 'POST', body: { email } }),
    resetPassword: ({ token, password }) => request('/auth/password/reset', { method: 'POST', body: { token, password } }),
    verifyEmail: token => request('/auth/email/verify', { method: 'POST', body: { token } }),
    resendVerification: email => request('/auth/email/resend', { method: 'POST', body: { email } }),
    logout: async () => { const result = await request('/auth/logout', { method: 'POST', body: {} }); csrfToken = null; return result; },
    listRequests: () => request('/requests'), projectWorkspaces: () => request('/project-workspaces'), listStoreOptions: () => request('/workspace-store-options'),
    workspaceStores: (workspaceId, filters = {}) => { if (!workspaceId) throw new Error('workspace_id_required'); const params = new URLSearchParams({ workspace_id: workspaceId }); for (const key of ['status', 'lifecycle', 'kind', 'q', 'offset']) if (filters[key] !== undefined && filters[key] !== '') params.set(key, String(filters[key])); return request(`/workspace-stores?${params.toString()}`); },
    listStoreDrafts: () => request('/store-drafts'),
    loadStoreWorkspace: async storeId => {
      if (!storeId) throw new Error('store_id_required');
      const [products, orders, customers, discounts, shippingZones, inventory, domains] = await Promise.all([
        request(`/stores/${encodeURIComponent(storeId)}/products`),
        request(`/stores/${encodeURIComponent(storeId)}/orders`),
        request(`/stores/${encodeURIComponent(storeId)}/customers`),
        request(`/stores/${encodeURIComponent(storeId)}/discounts`),
        request(`/stores/${encodeURIComponent(storeId)}/shipping-zones`),
        request(`/stores/${encodeURIComponent(storeId)}/inventory`),
        request(`/stores/${encodeURIComponent(storeId)}/domains`)
      ]);
      return {
        storeId,
        products: Array.isArray(products?.products) ? products.products : [],
        orders: Array.isArray(orders?.orders) ? orders.orders : [],
        customers: Array.isArray(customers?.customers) ? customers.customers : [],
        discounts: Array.isArray(discounts?.discounts) ? discounts.discounts : [],
        shippingZones: Array.isArray(shippingZones?.shipping_zones) ? shippingZones.shipping_zones : [],
        inventory: Array.isArray(inventory?.movements) ? inventory.movements : [],
        domains: Array.isArray(domains?.domains) ? domains.domains : []
      };
    },
    createRequest: details => request('/requests', { method: 'POST', body: details }),
    listFormationDocuments: formationId => { const params = new URLSearchParams(); if (formationId) params.set('request', formationId); return request(`/formation-documents${params.size ? `?${params.toString()}` : ''}`); },
    submitFormationSelection: details => request('/formation-selections', { method: 'POST', body: details }), listServiceCatalog: () => request('/services/catalog'), listAdminRequests: () => request('/admin/requests'),
    updateRequestStatus: (requestId, details) => { if (!requestId) throw new Error('request_id_required'); return request(`/requests/${encodeURIComponent(requestId)}/status`, { method: 'POST', body: details }); },
    createStoreDraft: details => request('/store-drafts', { method: 'POST', body: details }), updateStoreDraft: (storeId, details) => { if (!storeId) throw new Error('store_id_required'); return request(`/store-drafts/${encodeURIComponent(storeId)}`, { method: 'PATCH', body: details }); },
    listAdminStoreReviews: () => request('/admin/store-reviews'), reviewStoreDraft: (storeId, details) => { if (!storeId) throw new Error('store_id_required'); return request(`/admin/store-drafts/${encodeURIComponent(storeId)}/review`, { method: 'POST', body: details }); },
    listStoreMembers: storeId => { if (!storeId) throw new Error('store_id_required'); return request(`/admin/stores/${encodeURIComponent(storeId)}/members`); },
    addStoreMember: (storeId, details) => { if (!storeId) throw new Error('store_id_required'); return request(`/admin/stores/${encodeURIComponent(storeId)}/members`, { method: 'POST', body: details }); },
    updateStoreMember: (storeId, userId, details) => { if (!storeId || !userId) throw new Error('member_identity_required'); return request(`/admin/stores/${encodeURIComponent(storeId)}/members/${encodeURIComponent(userId)}`, { method: 'PATCH', body: details }); },
    removeStoreMember: (storeId, userId) => { if (!storeId || !userId) throw new Error('member_identity_required'); return request(`/admin/stores/${encodeURIComponent(storeId)}/members/${encodeURIComponent(userId)}`, { method: 'DELETE', body: {} }); },
    listCustomers: storeId => { if (!storeId) throw new Error('store_id_required'); return request(`/stores/${encodeURIComponent(storeId)}/customers`); },
    createCustomer: (storeId, details) => { if (!storeId) throw new Error('store_id_required'); return request(`/stores/${encodeURIComponent(storeId)}/customers`, { method: 'POST', body: details }); },
    updateCustomer: (storeId, customerId, details, revision) => { if (!storeId || !customerId) throw new Error('customer_identity_required'); if (!Number.isSafeInteger(revision) || revision < 1) throw new Error('customer_revision_required'); return request(`/stores/${encodeURIComponent(storeId)}/customers/${encodeURIComponent(customerId)}`, { method: 'PATCH', body: details, headers: { 'If-Match': String(revision) } }); },
    listOrders: storeId => { if (!storeId) throw new Error('store_id_required'); return request(`/stores/${encodeURIComponent(storeId)}/orders`); }, createOrder: (storeId, details) => { if (!storeId) throw new Error('store_id_required'); return request(`/stores/${encodeURIComponent(storeId)}/orders`, { method: 'POST', body: details }); }, updateOrder: (storeId, orderId, details) => { if (!storeId || !orderId) throw new Error('order_identity_required'); return request(`/stores/${encodeURIComponent(storeId)}/orders/${encodeURIComponent(orderId)}`, { method: 'PATCH', body: details }); },
    listInventoryMovements: storeId => { if (!storeId) throw new Error('store_id_required'); return request(`/stores/${encodeURIComponent(storeId)}/inventory`); }, adjustInventory: (storeId, details) => { if (!storeId) throw new Error('store_id_required'); return request(`/stores/${encodeURIComponent(storeId)}/inventory`, { method: 'POST', body: details }); },
    listDiscounts: storeId => { if (!storeId) throw new Error('store_id_required'); return request(`/stores/${encodeURIComponent(storeId)}/discounts`); }, createDiscount: (storeId, details) => { if (!storeId) throw new Error('store_id_required'); return request(`/stores/${encodeURIComponent(storeId)}/discounts`, { method: 'POST', body: details }); }, updateDiscount: (storeId, discountId, details) => { if (!storeId || !discountId) throw new Error('discount_identity_required'); return request(`/stores/${encodeURIComponent(storeId)}/discounts/${encodeURIComponent(discountId)}`, { method: 'PATCH', body: details }); },
    listShippingZones: storeId => { if (!storeId) throw new Error('store_id_required'); return request(`/stores/${encodeURIComponent(storeId)}/shipping-zones`); }, createShippingZone: (storeId, details) => { if (!storeId) throw new Error('store_id_required'); return request(`/stores/${encodeURIComponent(storeId)}/shipping-zones`, { method: 'POST', body: details }); }, updateShippingZone: (storeId, zoneId, details) => { if (!storeId || !zoneId) throw new Error('shipping_zone_identity_required'); return request(`/stores/${encodeURIComponent(storeId)}/shipping-zones/${encodeURIComponent(zoneId)}`, { method: 'PATCH', body: details }); },
    listDomains: storeId => { if (!storeId) throw new Error('store_id_required'); return request(`/stores/${encodeURIComponent(storeId)}/domains`); }, requestDomainVerification: (storeId, hostname) => { if (!storeId) throw new Error('store_id_required'); return request(`/stores/${encodeURIComponent(storeId)}/domains`, { method: 'POST', body: { hostname } }); },
    listProducts: storeId => { if (!storeId) throw new Error('store_id_required'); return request(`/stores/${encodeURIComponent(storeId)}/products`); }, createProduct: (storeId, details) => { if (!storeId) throw new Error('store_id_required'); return request(`/stores/${encodeURIComponent(storeId)}/products`, { method: 'POST', body: details }); }, updateProduct: (storeId, productId, details, revision) => { if (!storeId || !productId) throw new Error('product_identity_required'); if (!Number.isSafeInteger(revision) || revision < 1) throw new Error('product_revision_required'); return request(`/stores/${encodeURIComponent(storeId)}/products/${encodeURIComponent(productId)}`, { method: 'PATCH', body: details, headers: { 'If-Match': String(revision) } }); },
    listPaymentTransactionsForStore: storeId => { if (!storeId) throw new Error('store_id_required'); return request(`/stores/${encodeURIComponent(storeId)}/payments/transactions`); },
    createCashOnDeliveryTransaction: (storeId, details) => { if (!storeId) throw new Error('store_id_required'); const key = details?.idempotency_key || `cod:${Date.now()}:${Math.random().toString(36).slice(2)}`; return request(`/stores/${encodeURIComponent(storeId)}/payments/transactions`, { method: 'POST', body: { ...details, provider: 'cod', idempotency_key: key }, headers: { 'Idempotency-Key': key } }); },
    listFinancialInstruments: storeId => { if (!storeId) throw new Error('store_id_required'); return request(`/stores/${encodeURIComponent(storeId)}/finance/instruments`); },
    addBankAccount: (storeId, details) => { if (!storeId) throw new Error('store_id_required'); return request(`/stores/${encodeURIComponent(storeId)}/finance/instruments/bank_account`, { method: 'POST', body: details }); },
    addVisaCard: (storeId, details) => { if (!storeId) throw new Error('store_id_required'); return request(`/stores/${encodeURIComponent(storeId)}/finance/instruments/visa_card`, { method: 'POST', body: details }); },
    addCryptoWallet: (storeId, details) => { if (!storeId) throw new Error('store_id_required'); return request(`/stores/${encodeURIComponent(storeId)}/finance/instruments/crypto_wallet`, { method: 'POST', body: details }); },
    disableFinancialInstrument: (storeId, type, id) => { if (!storeId || !type || !id) throw new Error('financial_instrument_identity_required'); return request(`/stores/${encodeURIComponent(storeId)}/finance/instruments/${encodeURIComponent(type)}/${encodeURIComponent(id)}`, { method: 'DELETE', body: {} }); },
    listServiceRequests: () => request('/services/requests'),
    createServiceRequest: details => request('/services/requests', { method: 'POST', body: details }),
    updateServiceRequest: (requestId, details) => { if (!requestId) throw new Error('service_request_id_required'); return request(`/services/requests/${encodeURIComponent(requestId)}`, { method: 'PATCH', body: details }); },
    listFormationCases: () => request('/formation/cases'),
    createFormationCase: details => request('/formation/cases', { method: 'POST', body: details }),
    updateFormationCase: (caseId, details) => { if (!caseId) throw new Error('formation_case_id_required'); return request(`/formation/cases/${encodeURIComponent(caseId)}`, { method: 'PATCH', body: details }); },
    addFormationDocument: (caseId, details) => { if (!caseId) throw new Error('formation_case_id_required'); return request(`/formation/cases/${encodeURIComponent(caseId)}/documents`, { method: 'POST', body: details }); },
    listNotifications: () => request('/notifications'),
    markNotificationRead: notificationId => { if (!notificationId) throw new Error('notification_id_required'); return request(`/notifications/${encodeURIComponent(notificationId)}/read`, { method: 'POST', body: {} }); },
    listSupportTickets: () => request('/support/tickets'),
    createSupportTicket: details => request('/support/tickets', { method: 'POST', body: details }),
    listSupportMessages: ticketId => { if (!ticketId) throw new Error('ticket_id_required'); return request(`/support/tickets/${encodeURIComponent(ticketId)}`); },
    addSupportMessage: (ticketId, body) => { if (!ticketId) throw new Error('ticket_id_required'); return request(`/support/tickets/${encodeURIComponent(ticketId)}/messages`, { method: 'POST', body: { body } }); },
    updateSupportTicket: (ticketId, details) => { if (!ticketId) throw new Error('ticket_id_required'); return request(`/support/tickets/${encodeURIComponent(ticketId)}`, { method: 'PATCH', body: details }); },
    getAnalyticsOverview: storeId => request(storeId ? `/analytics/overview?store_id=${encodeURIComponent(storeId)}` : '/analytics/overview'),
    getWallet: (currency = 'USD', ledger = false) => request(`/wallet${ledger ? '/ledger' : ''}?currency=${encodeURIComponent(currency)}`),
    listSubscriptions: () => request('/billing/subscriptions'),
    listInvoices: () => request('/billing/invoices'),
    listPaymentTransactions: () => request('/billing/transactions'),
    listAdminAudit: () => request('/admin/audit'),
    submitStoreDraft: storeId => { if (!storeId) throw new Error('store_id_required'); return request(`/store-drafts/${encodeURIComponent(storeId)}/submit`, { method: 'POST', body: {} }); }
  });
}

