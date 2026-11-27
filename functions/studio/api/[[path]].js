const WORKER_ORIGIN = 'https://staging.qabs1.store';

const EXACT_ROUTES = new Map([
  ['/auth/csrf', new Set(['GET', 'HEAD'])],
  ['/auth/login', new Set(['POST'])],
  ['/auth/signup', new Set(['POST'])],
  ['/auth/logout', new Set(['POST'])],
  ['/auth/me', new Set(['GET', 'HEAD'])],
  ['/platform/stores', new Set(['GET', 'HEAD', 'POST'])]
]);

function allowedMethods(path) {
  const exact = EXACT_ROUTES.get(path);
  if (exact) return exact;

  const storeResource = path.match(/^\/platform\/stores\/([A-Za-z0-9_-]+)$/);
  if (storeResource) return new Set(['GET', 'HEAD']);

  const storeSubresource = path.match(/^\/platform\/stores\/([A-Za-z0-9_-]+)\/(config|products|orders)$/);
  if (storeSubresource) {
    if (storeSubresource[2] === 'config') return new Set(['GET', 'HEAD', 'PATCH']);
    return new Set(['GET', 'HEAD', 'POST']);
  }

  return null;
}

export async function onRequest({ request }) {
  const incoming = new URL(request.url);
  const prefix = '/studio/api/';
  if (!incoming.pathname.startsWith(prefix)) return new Response('Not Found', { status: 404 });

  const path = '/' + incoming.pathname.slice(prefix.length);
  const methods = allowedMethods(path);
  if (!methods) return Response.json({ error: 'ROUTE_NOT_ALLOWED' }, { status: 404 });
  if (!methods.has(request.method)) return Response.json({ error: 'METHOD_NOT_ALLOWED' }, { status: 405 });

  try {
    const workerUrl = new URL('/api' + path + incoming.search, WORKER_ORIGIN);
    const headers = new Headers();
    for (const name of ['accept', 'content-type', 'cookie', 'idempotency-key', 'x-csrf-token']) {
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
    const response = await fetch(upstream);
    const out = new Response(response.body, response);
    out.headers.set('cache-control', 'no-store');
    out.headers.set('x-content-type-options', 'nosniff');
    return out;
  } catch (error) {
    console.error('QABS_PR164_SERVICE_BINDING_ERROR', error?.stack || error);
    return Response.json({
      error: 'STAGING_UPSTREAM_FAILED',
      diagnostic: String(error?.message || error).slice(0, 500)
    }, { status: 502, headers: { 'cache-control': 'no-store', 'x-content-type-options': 'nosniff' } });
  }
}
