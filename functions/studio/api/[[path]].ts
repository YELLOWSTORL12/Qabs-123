// Preview-only Pages Function proxy for the Studio API.
// The production branch deliberately does not forward API traffic through this function.
export async function onRequest(context: { request: Request; env: { STUDIO_API?: { fetch: (request: Request) => Promise<Response> }; CF_PAGES_BRANCH?: string } }): Promise<Response> {
  const { request, env } = context;
  const url = new URL(request.url);
  if (env.CF_PAGES_BRANCH !== 'test/native-inventory-isolation-mainline') {
    return Response.json({ error: 'studio_api_preview_only' }, { status: 404, headers: { 'Cache-Control': 'no-store' } });
  }
  if (url.hostname !== 'qabs-portal-preview.pages.dev' && !url.hostname.endsWith('.qabs-portal-preview.pages.dev') && url.hostname !== 'preview.qabs1.store') {
    return Response.json({ error: 'studio_api_host_not_allowed' }, { status: 403, headers: { 'Cache-Control': 'no-store' } });
  }
  if (!url.pathname.startsWith('/studio/api/')) {
    return Response.json({ error: 'not_found' }, { status: 404, headers: { 'Cache-Control': 'no-store' } });
  }
  if (!env.STUDIO_API?.fetch) {
    return Response.json({ error: 'studio_api_binding_unavailable' }, { status: 503, headers: { 'Cache-Control': 'no-store' } });
  }
  const originalOrigin = request.headers.get('Origin');
  if (!['GET', 'HEAD', 'OPTIONS'].includes(request.method) && originalOrigin !== url.origin) {
    return Response.json({ error: 'origin_rejected' }, { status: 403, headers: { 'Cache-Control': 'no-store' } });
  }
  const forwarded = new Request(request);
  const headers = new Headers(forwarded.headers);
  // The isolated staging Worker is configured for the QABS preview origin.
  // This rewrite happens only after validating that the browser request is same-origin.
  if (!['GET', 'HEAD', 'OPTIONS'].includes(request.method)) headers.set('Origin', 'https://preview.qabs1.store');
  return env.STUDIO_API.fetch(new Request(forwarded, { headers }));
}
