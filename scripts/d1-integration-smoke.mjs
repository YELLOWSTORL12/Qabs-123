#!/usr/bin/env node
// Safe preview-only D1 smoke runner. It never writes data.
const DEFAULT_ORIGIN = 'https://qabs-portal-ui-preview-20261204.httpsstagingqabs1store.workers.dev';
const allowedHosts = new Set(['qabs-portal-ui-preview-20261204.httpsstagingqabs1store.workers.dev', 'preview.qabs1.store', 'localhost', '127.0.0.1']);

export function validatePreviewOrigin(value) {
  const url = new URL(value || DEFAULT_ORIGIN);
  if (url.protocol !== 'https:' && !['localhost', '127.0.0.1'].includes(url.hostname)) throw new Error('D1 smoke requires an HTTPS preview origin');
  if (!allowedHosts.has(url.hostname) || url.username || url.password || url.pathname !== '/' || url.search || url.hash) throw new Error('D1 smoke origin is not an approved preview origin');
  return url;
}

async function get(url, cookie = '', fetchImpl = fetch) {
  const headers = { Accept: 'application/json' };
  if (cookie) headers.Cookie = cookie;
  try {
    const response = await fetchImpl(url, { method: 'GET', redirect: 'manual', headers, signal: AbortSignal.timeout(15000) });
    const contentType = response.headers.get('content-type') || '';
    const body = contentType.includes('application/json') ? await response.json().catch(() => null) : null;
    return { status: response.status, body, contentType: contentType.split(';')[0] };
  } catch (error) {
    return { status: null, body: null, contentType: '', error: error instanceof Error ? error.message : 'network_error' };
  }
}

export async function runD1Smoke({ origin = process.env.QABS_D1_PREVIEW_ORIGIN || DEFAULT_ORIGIN, cookieA = process.env.QABS_TEST_COOKIE_A || '', cookieB = process.env.QABS_TEST_COOKIE_B || '', fetchImpl = fetch } = {}) {
  const base = validatePreviewOrigin(origin);
  const health = await get(new URL('/health', base), '', fetchImpl);
  const config = await get(new URL('/studio/api/config', base), '', fetchImpl);
  const result = {
    origin: base.origin,
    health: { status: health.status, ok: health.status === 200 && health.contentType === 'application/json' },
    config: { status: config.status, ok: config.status === 200 && config.contentType === 'application/json' },
    authenticated: false,
    tenantIsolation: null,
    complete: false,
    reason: ''
  };
  if (!cookieA || !cookieB) {
    result.reason = 'two independent preview test cookies are required';
    return result;
  }
  const [meA, meB, storesA, storesB] = await Promise.all([
    get(new URL('/studio/api/me', base), cookieA, fetchImpl),
    get(new URL('/studio/api/me', base), cookieB, fetchImpl),
    get(new URL('/studio/api/store-drafts', base), cookieA, fetchImpl),
    get(new URL('/studio/api/store-drafts', base), cookieB, fetchImpl)
  ]);
  result.authenticated = meA.status === 200 && meB.status === 200 && meA.body?.id && meB.body?.id && meA.body.id !== meB.body.id && storesA.status === 200 && storesB.status === 200;
  const idsA = new Set((storesA.body?.stores || []).map(item => item.id));
  const idsB = new Set((storesB.body?.stores || []).map(item => item.id));
  result.tenantIsolation = [...idsA].every(id => !idsB.has(id)) && [...idsB].every(id => !idsA.has(id));
  result.complete = result.health.ok && result.config.ok && result.authenticated && result.tenantIsolation;
  result.reason = result.complete ? 'authenticated D1 read-only isolation checks passed' : 'preview Worker/D1/authentication checks did not all pass';
  return result;
}

if (process.argv[1]?.endsWith('/d1-integration-smoke.mjs')) {
  try {
    const result = await runD1Smoke();
    console.log(JSON.stringify(result, null, 2));
    if (process.env.QABS_D1_SMOKE_REQUIRED === 'true' && !result.complete) process.exitCode = 1;
  } catch (error) {
    console.error(error instanceof Error ? error.message : error);
    process.exitCode = 1;
  }
}
