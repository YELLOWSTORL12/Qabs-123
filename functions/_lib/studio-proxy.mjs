const unavailable = () => Response.json({ error: 'studio_api_unavailable' }, {
  status: 503,
  headers: { 'cache-control': 'no-store', 'x-content-type-options': 'nosniff' }
});

export async function forwardStudioRequest({ request, env, rewritePrefix = '', rewriteFromPrefix = '' }) {
  const binding = env?.STUDIO_API;
  if (!binding || typeof binding.fetch !== 'function') return unavailable();

  try {
    let upstreamRequest = request;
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
      upstreamRequest = new Request(target, request);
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
