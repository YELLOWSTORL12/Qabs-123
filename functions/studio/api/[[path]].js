import { canonicalizePreviewOrigin } from '../../_lib/studio-proxy.mjs';

export async function onRequest({ request, env }) {
  request = canonicalizePreviewOrigin(request);
  if (!request) {
    return Response.json({ error: 'origin_rejected' }, {
      status: 403,
      headers: { 'cache-control': 'no-store', 'x-content-type-options': 'nosniff' }
    });
  }
  const binding = env?.STUDIO_API;
  if (!binding || typeof binding.fetch !== 'function') {
    return Response.json({ error: 'studio_api_unavailable' }, {
      status: 503,
      headers: { 'cache-control': 'no-store', 'x-content-type-options': 'nosniff' }
    });
  }

  try {
    const upstream = await binding.fetch(request);
    const headers = new Headers(upstream.headers);
    headers.set('cache-control', 'no-store');
    headers.set('x-content-type-options', 'nosniff');
    headers.set('x-qabs-api-gateway', 'pages-service-binding');
    return new Response(upstream.body, {
      status: upstream.status,
      statusText: upstream.statusText,
      headers
    });
  } catch {
    return Response.json({ error: 'studio_api_unavailable' }, {
      status: 503,
      headers: { 'cache-control': 'no-store', 'x-content-type-options': 'nosniff' }
    });
  }
}
