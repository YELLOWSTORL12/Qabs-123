// Server-only, read-only bridge from an authenticated legacy QABS user to an
// explicitly linked Supabase profile. Never creates Auth users or identity links.
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

function config(env) {
  const base = typeof env?.SUPABASE_URL === 'string' ? env.SUPABASE_URL : '';
  const secret = typeof env?.SUPABASE_SECRET_KEY === 'string' ? env.SUPABASE_SECRET_KEY : '';
  if (!base || !secret) throw new Error('supabase_not_configured');
  let url;
  try { url = new URL(base); } catch { throw new Error('supabase_configuration_invalid'); }
  if (url.protocol !== 'https:' || url.username || url.password || url.search || url.hash) {
    throw new Error('supabase_configuration_invalid');
  }
  return { base: url.origin, secret };
}

async function selectOne(fetcher, base, secret, table, query) {
  const url = new URL('/rest/v1/' + table, base);
  for (const [key, value] of Object.entries(query)) url.searchParams.set(key, value);
  url.searchParams.set('limit', '2');
  let response;
  try {
    response = await fetcher(url, {
      method: 'GET',
      headers: { apikey: secret, Authorization: 'Bearer ' + secret, Accept: 'application/json' }
    });
  } catch {
    throw new Error('supabase_unavailable');
  }
  if (!response.ok) throw new Error('supabase_request_failed');
  let rows;
  try { rows = await response.json(); } catch { throw new Error('supabase_response_invalid'); }
  if (!Array.isArray(rows) || rows.length > 1) throw new Error('supabase_mapping_invalid');
  return rows[0] || null;
}

/**
 * Return a profile only when an operator/user-approved mapping already exists
 * in public.qabs_identity_links. legacyUserId must come from the authenticated
 * QABS session, never from an untrusted request body or query string.
 */
export async function getLinkedSupabaseProfile(env, legacyUserId, fetcher = fetch) {
  if (typeof legacyUserId !== 'string' || legacyUserId.length < 1 ||
      legacyUserId.length > 128 || legacyUserId.trim() !== legacyUserId) {
    throw new Error('legacy_user_id_invalid');
  }
  const { base, secret } = config(env);
  const link = await selectOne(fetcher, base, secret, 'qabs_identity_links', {
    select: 'supabase_user_id',
    legacy_user_id: 'eq.' + legacyUserId
  });
  if (!link) return null;
  if (typeof link.supabase_user_id !== 'string' || !UUID.test(link.supabase_user_id)) {
    throw new Error('supabase_mapping_invalid');
  }
  return selectOne(fetcher, base, secret, 'qabs_profiles', {
    select: 'id,display_name,avatar_url,legacy_user_id,created_at,updated_at',
    id: 'eq.' + link.supabase_user_id,
    legacy_user_id: 'eq.' + legacyUserId
  });
}
