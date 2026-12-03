#!/usr/bin/env node
// Read-only, unauthenticated smoke checks. Passing is not proof of authorization.
import { pathToFileURL } from 'node:url';

export const checks = [
  { path: '/', status: 200, contentType: 'text/html' },
  { path: '/login', status: 200, contentType: 'text/html' },
  { path: '/workspace', status: 200, contentType: 'text/html' },
  { path: '/studio/api/config', status: 200, contentType: 'application/json' },
  { path: '/health', status: 200, contentType: 'application/json' },
  { path: '/studio/api/me', status: 401, contentType: 'application/json' },
  { path: '/studio/api/store-drafts', status: 401, contentType: 'application/json' },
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
      return { path: check.path, status: response.status, contentType: contentType.split(';')[0],
        ok: response.status === check.status && contentType.split(';')[0].trim() === check.contentType };
    } catch {
      return { path: check.path, status: null, contentType: '', ok: false };
    }
  }));
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  try {
    const result = await smoke(process.argv[2] ?? 'https://preview.qabs1.store');
    for (const r of result) console.log(`${r.ok ? 'PASS' : 'FAIL'} ${r.path} status=${r.status ?? 'network-error'} content-type=${r.contentType || 'none'}`);
    console.log('Read-only smoke checks only; authenticated flows, isolation, security and payments are not tested.');
    if (result.some(r => !r.ok)) process.exitCode = 1;
  } catch (error) {
    console.error(`Invalid preview origin: ${error.message}`);
    process.exitCode = 1;
  }
}
