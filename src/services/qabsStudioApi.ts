/**
 * QABS Studio API client (acceptance-preview contract).
 *
 * This is intentionally separate from qabsApi.ts: Studio uses an HttpOnly
 * session cookie + CSRF token, not a Bearer token in browser storage.
 *
 * The API must be exposed on the same origin under /studio/api so the
 * __Host-qdp_session cookie (SameSite=Strict) is sent safely. Do not point
 * this client directly at the workers.dev origin from a different website.
 *
 * This client is not yet wired into AppContext. Keep demo data visibly marked
 * until authenticated contract and tenant-isolation tests have passed.
 */

export type StudioApiError = Error & {
  status?: number;
  code?: string;
};

export interface StudioUser {
  id: string;
  email: string;
  role: string;
  emailVerified?: boolean;
  csrf: string;
}

export interface StudioConfig {
  states?: string[];
  entities?: string[];
  registration?: boolean;
  emailVerification?: boolean;
  passwordRecovery?: boolean;
  emailCodeLogin?: boolean;
  googleSignIn?: boolean;
  [key: string]: unknown;
}

export interface StudioRequest {
  id: string;
  [key: string]: unknown;
}

export interface StudioStore {
  id: string;
  name?: string;
  [key: string]: unknown;
}

const API_PREFIX = '/studio/api';
let csrfToken: string | null = null;

function endpoint(path: string): string {
  return `${API_PREFIX}${path.startsWith('/') ? path : `/${path}`}`;
}

async function request<T>(
  path: string,
  init: RequestInit = {},
  csrf = false
): Promise<T> {
  const method = (init.method || 'GET').toUpperCase();
  const headers = new Headers(init.headers);
  headers.set('Accept', 'application/json');

  if (init.body !== undefined && !headers.has('Content-Type')) {
    headers.set('Content-Type', 'application/json');
  }

  if (csrf && !['GET', 'HEAD', 'OPTIONS'].includes(method)) {
    if (!csrfToken) {
      const me = await studioApi.me();
      csrfToken = me.csrf;
    }
    headers.set('X-CSRF-Token', csrfToken);
  }

  const response = await fetch(endpoint(path), {
    ...init,
    method,
    headers,
    credentials: 'same-origin',
    cache: 'no-store'
  });

  const payload = response.status === 204
    ? null
    : await response.json().catch(() => null);

  if (!response.ok) {
    if (response.status === 401) csrfToken = null;
    const error = new Error(
      payload?.error || payload?.message || `HTTP_${response.status}`
    ) as StudioApiError;
    error.status = response.status;
    error.code = payload?.code || payload?.error;
    throw error;
  }

  return payload as T;
}

export const studioApi = {
  config: () => request<StudioConfig>('/config'),

  me: async () => {
    const user = await request<StudioUser>('/me');
    csrfToken = user.csrf;
    return user;
  },

  login: async (email: string, password: string) => {
    csrfToken = null;
    const result = await request<{ ok: boolean }>('/auth/login', {
      method: 'POST',
      body: JSON.stringify({ email, password })
    });
    // The browser receives the HttpOnly session cookie. Never expose/store it.
    return result;
  },

  register: async (email: string, password: string) => {
    csrfToken = null;
    return request<{ ok: boolean }>('/auth/register', {
      method: 'POST',
      body: JSON.stringify({ email, password })
    });
  },

  logout: async () => {
    const result = await request<{ ok: boolean }>('/auth/logout', {
      method: 'POST'
    }, true);
    csrfToken = null;
    return result;
  },

  requests: () => request<{ requests: StudioRequest[] }>('/requests'),
  stores: () => request<{ stores?: StudioStore[]; workspaces?: StudioStore[] }>('/workspace-stores'),
  projects: () => request<{ projects: unknown[] }>('/project-workspaces')
};

/**
 * Deliberately no sessionStorage/localStorage token handling and no payment,
 * billing, refund, gateway activation, or write helpers are exposed here.
 */
