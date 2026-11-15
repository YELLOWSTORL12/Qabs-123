export interface StagingUser {
  id: string;
  email: string;
  role: string;
  fullName?: string | null;
  companyName?: string | null;
}

export interface StagingTenant {
  id: string;
  name: string;
  role: string;
}

export interface StagingDocument {
  id: string;
  filename: string;
  contentType: string;
  sizeBytes: number;
  createdAt: string;
}

export interface StagingStore {
  id: string;
  tenantId: string;
  name: string;
  slug: string;
  status: string;
  createdAt: string;
}

export interface StagingStoreSettings { storeId: string; description: string; contactEmail: string; currency: string; locale: 'ar' | 'en'; shippingNote: string; returnPolicy: string; updatedAt: string }

export interface StagingProduct {
  id: string;
  tenantId: string;
  storeId: string;
  name: string;
  sku: string;
  priceCents: number;
  stock: number;
  createdAt: string;
  updatedAt: string;
}

export interface StagingOrder {
  id: string;
  tenantId: string;
  storeId: string;
  customerEmail: string | null;
  status: string;
  totalCents: number;
  currency: string;
  payload: Record<string, unknown>;
  createdAt: string;
  updatedAt: string;
}

export interface StagingBillingSummary {
  subscription: { id: string; plan: string; interval: string; status: string; paymentEnabled: boolean; createdAt: string; updatedAt: string } | null;
  credits: { balanceUnits: number; updatedAt: string | null };
  invoices: Array<Record<string, unknown>>;
}

export interface StagingRequest {
  id: string;
  tenantId: string;
  createdBy: string;
  kind: string;
  status: string;
  payload: Record<string, unknown>;
  attemptId: string;
  createdAt: string;
  updatedAt: string;
}

export class StagingApiError extends Error {
  readonly status: number;
  readonly code: string;

  constructor(status: number, code: string) {
    super(code);
    this.name = 'StagingApiError';
    this.status = status;
    this.code = code;
  }
}

const apiBase = (import.meta.env.VITE_QABS_API_BASE_URL || '').trim().replace(/\/$/, '');
// Explicit opt-in. With an empty API base, requests stay same-origin and are
// forwarded by the preview Worker service binding to the isolated Staging API.
export const stagingApiEnabled = import.meta.env.VITE_QABS_STAGING_MODE === 'true' || Boolean(apiBase);

async function request<T>(path: string, init: RequestInit = {}): Promise<T> {
  const headers = new Headers(init.headers);
  if (init.body && !(init.body instanceof FormData) && !headers.has('content-type')) headers.set('content-type', 'application/json');
  const response = await fetch(`${apiBase}${path}`, { ...init, headers, credentials: 'include' });
  let payload: T & { error?: string };
  try {
    payload = (await response.json()) as T & { error?: string };
  } catch {
    throw new StagingApiError(response.status, 'INVALID_API_RESPONSE');
  }
  if (!response.ok) throw new StagingApiError(response.status, payload.error || 'STAGING_API_ERROR');
  return payload;
}

export const stagingAuthApi = {
  login(email: string, password: string) {
    return request<{ ok: true; user: StagingUser }>('/api/auth/login', {
      method: 'POST',
      body: JSON.stringify({ email, password })
    });
  },
  register(email: string, password: string, fullName: string, companyName?: string) {
    return request<{ ok: true; user: StagingUser }>('/api/auth/signup', {
      method: 'POST',
      body: JSON.stringify({ email, password, fullName, companyName: companyName || '' })
    });
  },
  updateProfile(fullName: string, companyName: string) {
    return request<{ ok: true; user: StagingUser }>('/api/auth/profile', {
      method: 'PATCH',
      body: JSON.stringify({ fullName, companyName })
    });
  },
  logout() {
    return request<{ ok: true }>('/api/auth/logout', { method: 'POST' });
  },
  me() {
    return request<{ user: StagingUser | null }>('/api/auth/me');
  }
};

export const stagingPlatformApi = {
  me() {
    return request<{ user: StagingUser; tenant: StagingTenant }>('/api/platform/me');
  },
  listRequests() {
    return request<{ requests: StagingRequest[] }>('/api/platform/requests');
  },
  listAdminRequests(status?: string) {
    const query = status ? '?status=' + encodeURIComponent(status) : '';
    return request<{ requests: Array<StagingRequest & { requesterEmail: string }> }>('/api/platform/admin/requests' + query);
  },
  updateAdminInquiryStatus(id: string, status: string) {
    return request<{ ok: boolean; inquiry: { id: string; status: string } }>(`/api/platform/admin/inquiries/${encodeURIComponent(id)}/status`, { method: 'POST', body: JSON.stringify({ status }) });
  },
  listAdminInquiries() {
    return request<{ inquiries: Array<{ id: string; name: string; email: string; service: string; details: string; status: string; createdAt: string }> }>('/api/platform/admin/inquiries');
  },
  updateRequestStatus(id: string, status: string) {
    return request<{ request: StagingRequest }>(`/api/platform/requests/${encodeURIComponent(id)}/status`, {
      method: 'POST', body: JSON.stringify({ status })
    });
  },
  createRequest(kind: string, attemptId: string, payload: Record<string, unknown>) {
    return request<{ request: StagingRequest; replayed: boolean }>('/api/platform/requests', {
      method: 'POST',
      body: JSON.stringify({ kind, attempt_id: attemptId, payload })
    });
  },
  getRequest(id: string) {
    return request<{ request: StagingRequest }>(`/api/platform/requests/${encodeURIComponent(id)}`);
  },
  listMessages(id: string) {
    return request<{ messages: Array<{ id: string; requestId: string; body: string; authorId: string; createdAt: string }> }>(
      `/api/platform/requests/${encodeURIComponent(id)}/messages`
    );
  },
  listRequestActivity(id: string) {
    return request<{ events: Array<{ id: string; type: 'created' | 'status' | 'message'; from: string | null; to: string | null; createdAt: string }> }>(
      `/api/platform/requests/${encodeURIComponent(id)}/activity`
    );
  },
  addMessage(id: string, message: string) {
    return request<{ message: { id: string; requestId: string; body: string; authorId: string; createdAt: string } }>(
      `/api/platform/requests/${encodeURIComponent(id)}/messages`,
      { method: 'POST', body: JSON.stringify({ body: message }) }
    );
  }
};


export const stagingCommerceApi = {
  listDocuments() {
    return request<{ documents: StagingDocument[] }>('/api/platform/documents');
  },
  uploadDocument(file: File) {
    const form = new FormData();
    form.append('file', file, file.name);
    return request<{ document: StagingDocument }>('/api/platform/documents', { method: 'POST', body: form });
  },
  documentUrl(id: string) {
    return `${apiBase}/api/platform/documents/${encodeURIComponent(id)}`;
  },
  listStores() {
    return request<{ stores: StagingStore[] }>('/api/platform/stores');
  },
  createStore(name: string, slug: string) {
    return request<{ store: StagingStore }>('/api/platform/stores', { method: 'POST', body: JSON.stringify({ name, slug }) });
  },
  listProducts(storeId: string) {
    return request<{ products: StagingProduct[] }>(`/api/platform/stores/${encodeURIComponent(storeId)}/products`);
  },
  createProduct(storeId: string, input: { name: string; sku: string; priceCents: number; stock: number }) {
    return request<{ product: StagingProduct }>(`/api/platform/stores/${encodeURIComponent(storeId)}/products`, {
      method: 'POST',
      body: JSON.stringify({ name: input.name, sku: input.sku, price_cents: input.priceCents, stock: input.stock })
    });
  },
  getStoreSettings(storeId: string) {
    return request<{ settings: StagingStoreSettings }>(`/api/platform/stores/${encodeURIComponent(storeId)}/settings`);
  },
  updateStoreSettings(storeId: string, input: Omit<StagingStoreSettings, 'storeId' | 'updatedAt'>) {
    return request<{ settings: StagingStoreSettings; published: false }>(`/api/platform/stores/${encodeURIComponent(storeId)}/settings`, {
      method: 'PATCH',
      body: JSON.stringify({ description: input.description, contact_email: input.contactEmail, currency: input.currency, locale: input.locale, shipping_note: input.shippingNote, return_policy: input.returnPolicy })
    });
  },
  updateProduct(storeId: string, productId: string, input: { name: string; sku: string; priceCents: number; stock: number }) {
    return request<{ product: StagingProduct }>(`/api/platform/stores/${encodeURIComponent(storeId)}/products/${encodeURIComponent(productId)}`, {
      method: 'PATCH',
      body: JSON.stringify({ name: input.name, sku: input.sku, price_cents: input.priceCents, stock: input.stock })
    });
  },
  listOrders(storeId: string) {
    return request<{ orders: StagingOrder[] }>(`/api/platform/stores/${encodeURIComponent(storeId)}/orders`);
  },
  updateTestOrderStatus(storeId: string, orderId: string, status: 'pending' | 'reviewing' | 'approved' | 'cancelled') {
    return request<{ order: StagingOrder; paymentEnabled: false; fulfillmentEnabled: false }>(`/api/platform/stores/${encodeURIComponent(storeId)}/orders/${encodeURIComponent(orderId)}/status`, {
      method: 'PATCH', body: JSON.stringify({ status })
    });
  },
  createOrder(storeId: string, input: { totalCents: number; currency: string; customerEmail?: string; payload?: Record<string, unknown> }) {
    return request<{ order: StagingOrder; paymentEnabled: false }>(`/api/platform/stores/${encodeURIComponent(storeId)}/orders`, {
      method: 'POST',
      body: JSON.stringify({ total_cents: input.totalCents, currency: input.currency, customer_email: input.customerEmail, payload: input.payload || {} })
    });
  },
  billingSummary() {
    return request<StagingBillingSummary>('/api/platform/billing/summary');
  },
  consumeCredits(units: number, reason: string, idempotencyKey: string) {
    return request<{ consumedUnits: number; balanceUnits: number }>('/api/platform/billing/credits/consume', {
      method: 'POST',
      headers: { 'Idempotency-Key': idempotencyKey },
      body: JSON.stringify({ units, reason })
    });
  },
  recordAiUsage(units: number, model: string, idempotencyKey: string) {
    return request<{ usage: { id: string; model: string; units: number; createdAt: string }; balanceUnits: number }>('/api/platform/ai/usage', {
      method: 'POST',
      headers: { 'Idempotency-Key': idempotencyKey },
      body: JSON.stringify({ units, model })
    });
  },
  listAdminStores() {
    return request<{ stores: Array<{ id: string; name: string; slug: string; status: string; createdAt: string; productCount: number }> }>('/api/platform/admin/stores');
  },
  updateStoreReviewStatus(storeId: string, status: 'draft' | 'in_review' | 'approved' | 'rejected' | 'suspended') {
    return request<{ store: StagingStore; published: false }>(`/api/platform/admin/stores/${encodeURIComponent(storeId)}/status`, { method: 'POST', body: JSON.stringify({ status }) });
  },
  adminSummary() {
    return request<{ role: string; counts: Record<string, number>; billing: StagingBillingSummary }>('/api/platform/admin/summary');
  },
  listStaff() {
    return request<{ staff: Array<{ userId: string; email: string; role: string; createdAt: string }> }>('/api/platform/staff');
  },
  assignStaff(email: string, role: string) {
    return request<{ staff: { userId: string; email: string; role: string; createdAt: string } }>('/api/platform/staff', {
      method: 'POST',
      body: JSON.stringify({ email, role })
    });
  }
};
