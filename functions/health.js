export async function onRequest({ request, env }) {
  const binding = env?.STUDIO_API;
  if (!binding || typeof binding.fetch !== 'function') {
    return Response.json({ status: 'degraded', environment: 'preview', api: 'unavailable', payments: false, emailDisabled: false }, {
      status: 503,
      headers: { 'cache-control': 'no-store', 'x-content-type-options': 'nosniff' }
    });
  }

  try {
    const probeUrl = new URL('/studio/api/config', request.url);
    const probe = new Request(probeUrl, { method: 'GET', headers: { accept: 'application/json' } });
    const upstream = await binding.fetch(probe);
    const contentType = upstream.headers.get('content-type') || '';
    let payload = null;
    if (contentType.toLowerCase().includes('application/json')) {
      try { payload = await upstream.json(); } catch { payload = null; }
    }
    // Preview is healthy only when it is isolated and all outbound payment/email features remain disabled.
    const emailDisabled = payload?.emailVerification === false
      && payload?.passwordRecovery === false
      && payload?.emailCodeLogin === false;
    const ok = upstream.ok
      && payload?.stage === 'isolated-preview'
      && payload?.payments === false
      && emailDisabled;
    return Response.json({
      status: ok ? 'ok' : 'degraded',
      environment: 'preview',
      api: ok ? 'ok' : 'unavailable',
      payments: false,
      emailDisabled
    }, {
      status: ok ? 200 : 503,
      headers: { 'cache-control': 'no-store', 'x-content-type-options': 'nosniff' }
    });
  } catch {
    return Response.json({ status: 'degraded', environment: 'preview', api: 'unavailable', payments: false, emailDisabled: false }, {
      status: 503,
      headers: { 'cache-control': 'no-store', 'x-content-type-options': 'nosniff' }
    });
  }
}
