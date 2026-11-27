#!/usr/bin/env node
// Read-only, unauthenticated smoke checks. Passing is not proof of authorization.
import { pathToFileURL } from 'node:url';

export const checks = [
  { path: '/', status: 200, contentType: 'text/html' },
  { path: '/health', status: 200, contentType: 'application/json' },
  { path: '/studio/api/config', status: 200, contentType: 'application/json' },
  { path: '/studio/api/me', status: 401, contentType: 'application/json' },
  { path: '/studio/api/project-workspaces', status: 401, contentType: 'application/json' },
  { path: '/studio/api/project-catalog', status: 401, contentType: 'application/json' },
  { path: '/studio/api/workspace-stores', status: 401, contentType: 'application/json' },
  { path: '/studio/api/services/catalog', status: 401, contentType: 'application/json' },
  { path: '/studio/storefront-editor/qabs-fashion?draft=00000000-0000-0000-0000-000000000000&edit=1', status: 200, contentType: 'text/html' },
  { path: '/storefront-assets/editor.js', status: 200, contentType: 'application/javascript' },
  { path: '/studio/storefront-assets/editor.js', status: 200, contentType: 'application/javascript' },
  { path: '/storefront/qabs-fashion', status: 200, contentType: 'text/html' },
  { path: '/templates/catalog', status: 200, contentType: 'application/json' },
  { path: '/studio/templates/catalog', status: 200, contentType: 'application/json' },
  { path: '/api/store-content/00000000-0000-0000-0000-000000000000', status: 401, contentType: 'application/json' },
  { path: '/api/store-drafts', status: 401, contentType: 'application/json' },
];

export async function smoke(base, fetchImpl = fetch) {
  const url = new URL(base);
  if (url.protocol !== 'https:' || url.username || url.password || url.pathname !== '/' || url.search || url.hash) {
    throw new Error('Base must be an HTTPS origin without credentials, path, query or fragment');
  }
  return Promise.all(checks.map(async (check) => {
    try {
      const response = await fetchImpl(new URL(check.path, url), {
        method: 'GET', redirect: 'manual', signal: AbortSignal.timeout(10000),
        headers: { Accept: check.contentType },
      });
      const contentType = response.headers.get('content-type')?.toLowerCase() ?? '';
      const mimeType = contentType.split(';')[0].trim();
      let payload = null;
      if (mimeType === 'application/json') {
        try { payload = await response.json(); } catch { payload = null; }
      }
      const bodyOk = check.path === '/health'
        ? payload?.status === 'ok' && payload?.environment === 'preview' && payload?.api === 'ok' && payload?.payments === false && payload?.emailDisabled === true
        : check.path === '/studio/api/config'
          ? payload?.stage === 'isolated-preview' && payload?.payments === false && payload?.emailVerification === false && payload?.passwordRecovery === false && payload?.emailCodeLogin === false
          : ['/templates/catalog', '/studio/templates/catalog'].includes(check.path)
            ? Array.isArray(payload?.templates) && payload.templates.length > 0 && payload.published === false && payload.payments === false
            : true;
      return { path: check.path, status: response.status, contentType: mimeType, bodyOk,
        ok: response.status === check.status && mimeType === check.contentType && bodyOk };
    } catch {
      return { path: check.path, status: null, contentType: '', ok: false };
    }
  }));
}

export async function smokeWithRetry(base, fetchImpl = fetch, { attempts = 8, intervalMs = 10000 } = {}) {
  if (!Number.isInteger(attempts) || attempts < 1) throw new Error('attempts must be a positive integer');
  let result = [];
  for (let attempt = 0; attempt < attempts; attempt += 1) {
    result = await smoke(base, fetchImpl);
    if (result.every(item => item.ok)) return result;
    if (attempt + 1 < attempts && intervalMs > 0) {
      await new Promise(resolve => setTimeout(resolve, intervalMs));
    }
  }
  return result;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  try {
    const result = await smokeWithRetry(process.argv[2] ?? 'https://preview.qabs1.store');
    for (const r of result) console.log(`${r.ok ? 'PASS' : 'FAIL'} ${r.path} status=${r.status ?? 'network-error'} content-type=${r.contentType || 'none'}`);
    console.log('Read-only smoke checks only; authenticated flows, isolation, security and payments are not tested.');
    if (result.some(r => !r.ok)) process.exitCode = 1;
  } catch (error) {
    console.error(`Invalid preview origin: ${error.message}`);
    process.exitCode = 1;
  }
}
