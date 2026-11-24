const WORKER_ORIGIN = 'https://qabs-pr164-preview-5e10261.qabs1store.workers.dev';
const ALLOWED = [
  /^\/auth\/(?:login|signup|logout|me)$/,
  /^\/platform\/stores$/,
  /^\/platform\/stores\/[A-Za-z0-9_-]+$/
];

export async function onRequest({ request, env }) {
  const incoming = new URL(request.url);
  const prefix = '/studio/api/';
  if (!incoming.pathname.startsWith(prefix)) return new Response('Not Found', { status: 404 });
  const path = '/' + incoming.pathname.slice(prefix.length);
  if (!ALLOWED.some(pattern => pattern.test(path))) return Response.json({ error: 'ROUTE_NOT_ALLOWED' }, { status: 404 });
  if (!['GET', 'POST', 'HEAD'].includes(request.method)) return Response.json({ error: 'METHOD_NOT_ALLOWED' }, { status: 405 });
  if (!env.QABS_PR164_WORKER || typeof env.QABS_PR164_WORKER.fetch !== 'function') {
    return Response.json({ error: 'PREVIEW_SERVICE_UNAVAILABLE' }, { status: 503 });
  }
  const workerUrl = new URL(path + incoming.search, WORKER_ORIGIN);
  const headers = new Headers();
  for (const name of ['accept', 'content-type', 'cookie', 'idempotency-key']) {
    const value = request.headers.get(name);
    if (value) headers.set(name, value);
  }
  // The worker's own same-origin guard sees its canonical origin; browser-origin
  // requests are restricted to this dedicated Pages host before proxying.
  headers.set('origin', WORKER_ORIGIN);
  const upstream = new Request(workerUrl, {
    method: request.method,
    headers,
    body: ['GET', 'HEAD'].includes(request.method) ? undefined : request.body,
    redirect: 'error'
  });
  const response = await env.QABS_PR164_WORKER.fetch(upstream);
  const out = new Response(response.body, response);
  out.headers.set('cache-control', 'no-store');
  out.headers.set('x-content-type-options', 'nosniff');
  return out;
}
