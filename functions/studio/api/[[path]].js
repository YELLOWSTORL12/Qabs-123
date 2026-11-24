const WORKER_ORIGIN = 'https://qabs-pr164-preview-5e10261.qabs1store.workers.dev';

function isAllowedPath(path) {
  if (['/auth/login', '/auth/signup', '/auth/logout', '/auth/me', '/platform/stores'].includes(path)) return true;
  const parts = path.split('/');
  return parts.length === 4 && parts[1] === 'platform' && parts[2] === 'stores' && /^[A-Za-z0-9_-]+$/.test(parts[3]);
}

export async function onRequest({ request, env }) {
  const incoming = new URL(request.url);
  const prefix = '/studio/api/';
  if (!incoming.pathname.startsWith(prefix)) return new Response('Not Found', { status: 404 });
  const path = '/' + incoming.pathname.slice(prefix.length);
  if (!isAllowedPath(path)) return Response.json({ error: 'ROUTE_NOT_ALLOWED' }, { status: 404 });
  if (!['GET', 'POST', 'HEAD'].includes(request.method)) return Response.json({ error: 'METHOD_NOT_ALLOWED' }, { status: 405 });
  const binding = env?.QABS_PR164_WORKER;
  if (!binding || typeof binding.fetch !== 'function') return Response.json({ error: 'PREVIEW_SERVICE_UNAVAILABLE' }, { status: 503 });

  try {
    const workerUrl = new URL('/api' + path + incoming.search, WORKER_ORIGIN);
    const headers = new Headers();
    for (const name of ['accept', 'content-type', 'cookie', 'idempotency-key']) {
      const value = request.headers.get(name);
      if (value) headers.set(name, value);
    }
    headers.set('origin', WORKER_ORIGIN);
    const body = ['GET', 'HEAD'].includes(request.method) ? undefined : await request.arrayBuffer();
    const upstream = new Request(workerUrl, {
      method: request.method,
      headers,
      ...(body === undefined ? {} : { body }),
      redirect: 'manual'
    });
    const response = await binding.fetch(upstream);
    const out = new Response(response.body, response);
    out.headers.set('cache-control', 'no-store');
    out.headers.set('x-content-type-options', 'nosniff');
    return out;
  } catch (error) {
    console.error('QABS_PR164_SERVICE_BINDING_ERROR', error?.stack || error);
    return Response.json({
      error: 'PREVIEW_UPSTREAM_FAILED',
      diagnostic: String(error?.message || error).slice(0, 500)
    }, { status: 502, headers: { 'cache-control': 'no-store', 'x-content-type-options': 'nosniff' } });
  }
}
