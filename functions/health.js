export async function onRequest({ request, env }) {
  const binding = env?.STUDIO_API;
  const headers = {
    'cache-control': 'no-store',
    'x-content-type-options': 'nosniff'
  };

  if (!binding || typeof binding.fetch !== 'function') {
    return Response.json({
      status: 'degraded',
      environment: 'preview',
      api: 'unavailable',
      productionReady: false,
      payments: false,
      email: 'not_configured'
    }, { status: 503, headers });
  }

  try {
    // The preview Worker exposes /health at its root. /studio/api/config
    // is not part of the Worker contract and would incorrectly mark a live API
    // as unavailable.
    const probeUrl = new URL('/health', request.url);
    const upstream = await binding.fetch(new Request(probeUrl, {
      method: 'GET',
      headers: { accept: 'application/json' }
    }));
    const contentType = upstream.headers.get('content-type') || '';
    let payload = null;
    if (contentType.toLowerCase().includes('application/json')) {
      try { payload = await upstream.json(); } catch { payload = null; }
    }

    const ok = upstream.ok
      && payload?.service === 'QABS Preview Auth API'
      && payload?.environment === 'preview'
      && payload?.productionReady === false;

    return Response.json({
      status: ok ? 'ok' : 'degraded',
      environment: 'preview',
      api: ok ? 'ok' : 'unavailable',
      productionReady: false,
      payments: false,
      email: payload?.emailConfigured === true ? 'configured_unverified' : 'not_configured',
      emailDeliveryVerified: payload?.emailDeliveryVerified === true,
      registrationEnabled: payload?.emailConfigured === true && payload?.registrationEnabled === true,
      passwordRecoveryEnabled: payload?.emailConfigured === true && payload?.passwordRecoveryEnabled === true
    }, { status: ok ? 200 : 503, headers });
  } catch {
    return Response.json({
      status: 'degraded',
      environment: 'preview',
      api: 'unavailable',
      productionReady: false,
      payments: false,
      email: 'not_configured'
    }, { status: 503, headers });
  }
}
