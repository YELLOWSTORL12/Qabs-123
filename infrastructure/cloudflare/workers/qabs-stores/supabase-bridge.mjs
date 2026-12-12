const DEFAULT_SUPABASE_URL = 'https://vgdavgznubdvrklsxbkk.supabase.co';

function resolveSupabaseUrl(value) {
  const raw = value || DEFAULT_SUPABASE_URL;
  let url;
  try { url = new URL(raw); } catch { return null; }
  if (url.protocol !== 'https:' || !/^[a-z0-9-]+\.supabase\.co$/i.test(url.hostname) || url.username || url.password || url.search || url.hash || (url.pathname !== '/' && url.pathname !== '')) return null;
  return url.origin;
}

/**
 * Read-only connectivity probe. It never returns profile or identity-link rows.
 * The secret key is consumed only by this server-side Worker module.
 */
export async function supabaseBridgeReadiness(env, fetchImpl = fetch) {
  const secret = env?.SUPABASE_SECRET_KEY;
  const baseUrl = resolveSupabaseUrl(env?.SUPABASE_URL);
  if (typeof secret !== 'string' || !secret.trim() || !baseUrl) {
    return { configured: false, reachable: false, schemaReady: false, featureEnabled: false, issue: 'supabase_not_configured' };
  }

  let response;
  try {
    response = await fetchImpl(baseUrl + '/rest/v1/qabs_identity_links?select=legacy_user_id&limit=0', {
      method: 'GET',
      headers: {
        apikey: secret,
        Authorization: 'Bearer ' + secret,
        Accept: 'application/json'
      },
      redirect: 'manual',
      signal: AbortSignal.timeout(5000)
    });
  } catch (error) {
    const issue = error?.name === 'TimeoutError' || error?.name === 'AbortError'
      ? 'supabase_timeout'
      : 'supabase_unreachable';
    return { configured: true, reachable: false, schemaReady: false, featureEnabled: false, issue };
  }

  if (response.status >= 300 && response.status < 400) {
    await response.body?.cancel();
    return { configured: true, reachable: true, schemaReady: false, featureEnabled: false, issue: 'supabase_redirect_blocked' };
  }
  if (!response.ok) {
    await response.body?.cancel();
    return {
      configured: true,
      reachable: true,
      schemaReady: false,
      featureEnabled: false,
      issue: response.status === 401 || response.status === 403
        ? 'supabase_credentials_or_permissions'
        : response.status === 404
          ? 'supabase_table_unavailable'
          : 'supabase_request_failed'
    };
  }

  await response.body?.cancel();
  return { configured: true, reachable: true, schemaReady: true, featureEnabled: false, issue: null };
}
