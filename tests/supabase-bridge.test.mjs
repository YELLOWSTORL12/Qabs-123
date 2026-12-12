import test from 'node:test';
import assert from 'node:assert/strict';
import { supabaseBridgeReadiness } from '../infrastructure/cloudflare/workers/qabs-stores/supabase-bridge.mjs';

test('fails closed when the server secret is missing', async () => {
  const result = await supabaseBridgeReadiness({});
  assert.deepEqual(result, {
    configured: false, reachable: false, schemaReady: false,
    featureEnabled: false, issue: 'supabase_not_configured'
  });
});

test('rejects a non-Supabase or non-HTTPS endpoint without making a request', async () => {
  let called = false;
  const result = await supabaseBridgeReadiness({
    SUPABASE_SECRET_KEY: 'server-secret',
    SUPABASE_URL: 'http://attacker.example'
  }, async () => { called = true; throw new Error('must_not_fetch'); });
  assert.equal(called, false);
  assert.equal(result.issue, 'supabase_not_configured');
});

test('performs a read-only schema probe and never returns secret material', async () => {
  let request;
  const result = await supabaseBridgeReadiness({
    SUPABASE_SECRET_KEY: 'server-secret'
  }, async (url, init) => {
    request = { url, init };
    return new Response(null, { status: 200 });
  });
  assert.equal(request.init.method, 'GET');
  assert.match(request.url, /qabs_identity_links\?select=legacy_user_id&limit=0$/);
  assert.equal(request.init.headers.apikey, 'server-secret');
  assert.equal(request.init.headers.Authorization, 'Bearer server-secret');
  assert.equal(result.schemaReady, true);
  assert.equal(result.featureEnabled, false);
  assert.equal(JSON.stringify(result).includes('server-secret'), false);
});

test('blocks redirects and reports permission failures without exposing response bodies', async () => {
  const env = { SUPABASE_SECRET_KEY: 'server-secret' };
  const redirect = await supabaseBridgeReadiness(env, async () =>
    new Response(null, { status: 302, headers: { Location: 'https://attacker.example' } }));
  assert.equal(redirect.issue, 'supabase_redirect_blocked');
  const denied = await supabaseBridgeReadiness(env, async () =>
    new Response('sensitive upstream response', { status: 403 }));
  assert.equal(denied.issue, 'supabase_credentials_or_permissions');
  assert.equal(JSON.stringify(denied).includes('sensitive'), false);
});

test('reports missing table, upstream errors, and timeouts with safe issue codes', async () => {
  const env = { SUPABASE_SECRET_KEY: 'server-secret' };
  const missing = await supabaseBridgeReadiness(env, async () => new Response('private detail', { status: 404 }));
  assert.equal(missing.issue, 'supabase_table_unavailable');
  assert.equal(JSON.stringify(missing).includes('private detail'), false);

  const failed = await supabaseBridgeReadiness(env, async () => new Response('private detail', { status: 500 }));
  assert.equal(failed.issue, 'supabase_request_failed');
  assert.equal(failed.featureEnabled, false);

  const timeout = await supabaseBridgeReadiness(env, async () => {
    const error = new Error('deadline');
    error.name = 'TimeoutError';
    throw error;
  });
  assert.equal(timeout.issue, 'supabase_timeout');
  assert.equal(timeout.reachable, false);
});
