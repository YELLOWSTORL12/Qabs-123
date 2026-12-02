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
    const healthUrl = new URL('/studio/health', request.url);
    const configUrl = new URL('/studio/api/config', request.url);
    const [healthResponse, configResponse] = await Promise.all([
      binding.fetch(new Request(healthUrl, { method: 'GET', headers: { accept: 'application/json' } })),
      binding.fetch(new Request(configUrl, { method: 'GET', headers: { accept: 'application/json' } }))
    ]);
    const [payload, config] = await Promise.all([
      healthResponse.json().catch(() => null),
      configResponse.json().catch(() => null)
    ]);

    // Match the deployed qabs-digital-portal-staging Worker contract.
    const ok = healthResponse.ok
      && configResponse.ok
      && payload?.service === 'Qabs Digital Portal'
      && payload?.environment === 'isolated-preview'
      && payload?.productionReady === false
      && payload?.payments === false
      && config?.stage === 'isolated-preview'
      && config?.payments === false;

    return Response.json({
      status: ok ? 'ok' : 'degraded',
      environment: 'preview',
      api: ok ? 'ok' : 'unavailable',
      productionReady: false,
      payments: false,
      email: config?.emailVerification === true ? 'configured_unverified' : 'not_configured',
      emailDeliveryVerified: false,
      registrationEnabled: config?.registration === true && config?.emailVerification === true,
      passwordRecoveryEnabled: config?.passwordRecovery === true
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
