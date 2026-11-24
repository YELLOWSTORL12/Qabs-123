const WORKER_ORIGIN = 'https://qabs-pr164-preview-5e10261.qabs1store.workers.dev';
const ALLOWED = [
  /^\\/auth\\/(?:login|signup|logout|me)$/,
  /^\\/platform\\/stores$/,
  /^\\/platform\\/stores\\/[A-Za-z0-9_-]+$/
];

export async function onRequest({ request, env }) {
  const incoming = new URL(request.url);
  const prefix = '/studio/api/';
  if (!incoming.pathname.startsWith(prefix)) return new Response('Not Found', { status: 404 });
  const path = '/' + incoming.pathname.slice(prefix.length);
  if (!ALLOWED.some(pattern => pattern.test(path))) return Response.json({ error: 'ROUTE_NOT_ALLOWED' }, { status: 404 });
  if (!['GET', 'POST', 'HEAD'].includes(request.method)) return Response.json({ error: 'METHOD_NOT_ALLOWED' }, { status: 405 });
  const binding = env?.QABS_PR164_WORKER;
  if (!binding || typeof binding.fetch !== 'function') return Response.json({ error: 'PREVIEW_SERVICE_UNAVAILABLE' }, { status: 503 });

  try {
    const workerUrl = new URL(path + incoming.search, WORKER_ORIGIN);
    const headers = new Headers();
    for (const name of ['accept', 'content-type', 'cookie', 'idempotency-key']) {
      const value = request.headers.get(name);
      if (value) headers.set(name, value);
    }
    headers.set('origin', WORKER_ORIGIN);
    // Materialize the incoming body before crossing the Service Binding boundary.
    // Passing a live Request stream here can throw in the Pages runtime.
    const body = ['GET', 'HEAD'].includes(request.method) ? undefined : await request.arrayBuffer();
    const upstream = new Request(workerUrl, {
      method: request.method,
      headers,
      ...(body === undefined ? {} : { body }),
      redirect: 'error'
    });
    const response = await binding.fetch(upstream);
    const out = new Response(response.body, response);
    out.headers.set('cache-control', 'no-store');
    out.headers.set('x-content-type-options', 'nosniff');
    return out;
  } catch (error) {
    // Do not leak internal exception details or credentials to the browser.
    return Response.json({ error: 'PREVIEW_UPSTREAM_FAILED' }, { status: 502, headers: { 'cache-control': 'no-store', 'x-content-type-options': 'nosniff' } });
  }
}
