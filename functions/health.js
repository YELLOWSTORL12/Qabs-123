export async function onRequest({ request, env }) {
  const binding = env?.STUDIO_API;
  if (!binding || typeof binding.fetch !== 'function') {
    return Response.json({ status: 'degraded', environment: 'preview', api: 'unavailable', payments: false }, {
      status: 503,
      headers: { 'cache-control': 'no-store', 'x-content-type-options': 'nosniff' }
    });
  }

  try {
    const probeUrl = new URL('/studio/api/config', request.url);
    const probe = new Request(probeUrl, { method: 'GET', headers: { accept: 'application/json' } });
    const upstream = await binding.fetch(probe);
    const contentType = upstream.headers.get('content-type') || '';
    const ok = upstream.ok && contentType.toLowerCase().includes('application/json');
    await upstream.body?.cancel();
    return Response.json({
      status: ok ? 'ok' : 'degraded',
      environment: 'preview',
      api: ok ? 'ok' : 'unavailable',
      payments: false
    }, {
      status: ok ? 200 : 503,
      headers: { 'cache-control': 'no-store', 'x-content-type-options': 'nosniff' }
    });
  } catch {
    return Response.json({ status: 'degraded', environment: 'preview', api: 'unavailable', payments: false }, {
      status: 503,
      headers: { 'cache-control': 'no-store', 'x-content-type-options': 'nosniff' }
    });
  }
}
