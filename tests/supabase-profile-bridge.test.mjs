import test from 'node:test';
import assert from 'node:assert/strict';
import { getLinkedSupabaseProfile } from '../infrastructure/cloudflare/workers/qabs-stores/supabase-profile-bridge.mjs';

const env = { SUPABASE_URL: 'https://example.supabase.co', SUPABASE_SECRET_KEY: 'sb_secret_test_only' };
const userId = '123e4567-e89b-42d3-a456-426614174000';

test('returns null and does not query profiles when no explicit identity link exists', async () => {
  const calls = [];
  const result = await getLinkedSupabaseProfile(env, 'legacy-user-1', async (url, init) => {
    calls.push({ url: String(url), init });
    return new Response('[]', { status: 200 });
  });
  assert.equal(result, null);
  assert.equal(calls.length, 1);
  assert.match(calls[0].url, /qabs_identity_links/);
  assert.equal(calls[0].init.method, 'GET');
  assert.equal(calls[0].init.headers.apikey, env.SUPABASE_SECRET_KEY);
  assert.equal(calls[0].url.includes(env.SUPABASE_SECRET_KEY), false);
});

test('returns profile only after explicit mapping is found', async () => {
  const calls = [];
  const profile = { id: userId, display_name: 'Merchant', avatar_url: null, legacy_user_id: 'legacy-1' };
  const result = await getLinkedSupabaseProfile(env, 'legacy-1', async (url) => {
    calls.push(String(url));
    if (String(url).includes('qabs_identity_links')) {
      return new Response(JSON.stringify([{ supabase_user_id: userId }]), { status: 200 });
    }
    return new Response(JSON.stringify([profile]), { status: 200 });
  });
  assert.deepEqual(result, profile);
  assert.equal(calls.length, 2);
  assert.match(calls[1], /qabs_profiles/);
  assert.match(calls[1], /legacy_user_id=eq\.legacy-1/);
});

test('rejects untrusted or malformed legacy identifiers before making a request', async () => {
  let called = false;
  await assert.rejects(
    getLinkedSupabaseProfile(env, '  legacy-1 ', async () => { called = true; }),
    /legacy_user_id_invalid/
  );
  assert.equal(called, false);
});

test('fails closed when the identity mapping is malformed or duplicated', async () => {
  await assert.rejects(
    getLinkedSupabaseProfile(env, 'legacy-1', async () =>
      new Response(JSON.stringify([{ supabase_user_id: 'not-a-uuid' }]), { status: 200 })
    ),
    /supabase_mapping_invalid/
  );
  await assert.rejects(
    getLinkedSupabaseProfile(env, 'legacy-1', async () =>
      new Response(JSON.stringify([{ supabase_user_id: userId }, { supabase_user_id: userId }]), { status: 200 })
    ),
    /supabase_mapping_invalid/
  );
});

test('does not expose provider response details on upstream failure', async () => {
  await assert.rejects(
    getLinkedSupabaseProfile(env, 'legacy-1', async () =>
      new Response('private provider detail', { status: 500 })
    ),
    /supabase_request_failed/
  );
});

test('requires HTTPS and a server secret', async () => {
  await assert.rejects(
    getLinkedSupabaseProfile({ ...env, SUPABASE_URL: 'http://example.supabase.co' }, 'legacy-1'),
    /supabase_configuration_invalid/
  );
  await assert.rejects(
    getLinkedSupabaseProfile({ SUPABASE_URL: env.SUPABASE_URL }, 'legacy-1'),
    /supabase_not_configured/
  );
});
