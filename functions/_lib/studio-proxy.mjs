const unavailable = () => Response.json({ error: 'studio_api_unavailable' }, {
  status: 503,
  headers: { 'cache-control': 'no-store', 'x-content-type-options': 'nosniff' }
});

export function canonicalizePreviewOrigin(request) {
  const requestUrl = new URL(request.url);
  const origin = request.headers.get('Origin');
  if (!origin) return request;
  let parsedOrigin;
  try { parsedOrigin = new URL(origin); } catch {
    return null;
  }
  if (parsedOrigin.origin !== requestUrl.origin) return null;
  const host = requestUrl.hostname.toLowerCase();
  const approvedHost = host === 'preview.qabs1.store'
    || host === 'qabs-portal-preview.pages.dev'
    || host.endsWith('.qabs-portal-preview.pages.dev');
  if (!approvedHost) return null;
  const headers = new Headers(request.headers);
  headers.set('Origin', 'https://preview.qabs1.store');
  return new Request(request, { headers });
}

export async function forwardStudioRequest({ request, env, rewritePrefix = '', rewriteFromPrefix = '' }) {
  const binding = env?.STUDIO_API;
  if (!binding || typeof binding.fetch !== 'function') return unavailable();

  try {
    let upstreamRequest = canonicalizePreviewOrigin(request);
    if (!upstreamRequest) {
      return Response.json({ error: 'origin_rejected' }, {
        status: 403,
        headers: { 'cache-control': 'no-store', 'x-content-type-options': 'nosniff' }
      });
    }
    if (rewritePrefix || rewriteFromPrefix) {
      const target = new URL(request.url);
      if (rewriteFromPrefix) {
        if (target.pathname !== rewriteFromPrefix && !target.pathname.startsWith(`${rewriteFromPrefix}/`)) {
          return Response.json({ error: 'invalid_preview_route' }, {
            status: 404,
            headers: { 'cache-control': 'no-store', 'x-content-type-options': 'nosniff' }
          });
        }
        target.pathname = target.pathname.slice(rewriteFromPrefix.length) || '/';
      }
      if (rewritePrefix) target.pathname = `${rewritePrefix}${target.pathname === '/' ? '' : target.pathname}`;
      upstreamRequest = new Request(target, upstreamRequest);
    }

    const upstream = await binding.fetch(upstreamRequest);
    const headers = new Headers(upstream.headers);
    headers.set('cache-control', 'no-store');
    headers.set('x-content-type-options', 'nosniff');
    return new Response(upstream.body, {
      status: upstream.status,
      statusText: upstream.statusText,
      headers
    });
  } catch {
    return unavailable();
  }
}
