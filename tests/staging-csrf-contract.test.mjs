import test from 'node:test';
import assert from 'node:assert/strict';
import worker from '../infrastructure/cloudflare/workers/qabs-isolated-staging-worker-staging/entrypoint.mjs';
import { EXPECTED_D1_NAME, EXPECTED_D1_UUID, EXPECTED_R2_BUCKET } from '../infrastructure/cloudflare/workers/qabs-isolated-staging-worker-staging/manifest-guard.mjs';
const env = { DB: {}, DOCUMENTS_R2: {}, QABS_STAGING_ENV: 'staging', QABS_STAGING_D1_UUID: EXPECTED_D1_UUID, QABS_STAGING_D1_NAME: EXPECTED_D1_NAME, QABS_STAGING_DOCUMENTS_R2_BUCKET: EXPECTED_R2_BUCKET, RECOVERED_FORMATION: {fetch: async()=>new Response('unexpected')}, RECOVERED_DASHBOARD: {fetch: async()=>new Response('unexpected')}, RECOVERED_COMMERCE: {fetch: async()=>new Response('unexpected')} };
const origin = 'https://staging.example.invalid';
test('unified CSRF contract checks token, session and rejects duplicates', async () => {
  const session = 'qabs_staging_session=synthetic-session-a';
  const issued = await worker.fetch(new Request(origin + '/api/auth/csrf', {headers:{cookie:session}}), env);
  const token = (await issued.json()).csrfToken;
  const setCookie = issued.headers.get('set-cookie');
  for (const attr of [/^__Host-qabs_csrf=/, /; Path=\//, /; Secure/, /; HttpOnly/, /; SameSite=Strict/]) assert.match(setCookie, attr);
  assert.doesNotMatch(setCookie, /Domain=/i);
  const cookie = setCookie.split(';')[0];
  async function send(c, t) { return worker.fetch(new Request(origin + '/api/not-a-route', {method:'POST',headers:{origin, cookie: c, 'x-csrf-token':t}}), env); }
  assert.equal((await send(session + '; ' + cookie, token)).status, 404);
  for (const [c,t] of [[session,token],[session+'; '+cookie,'wrong'],[session+'; __Host-qabs_csrf=short','short'],[session+'; '+cookie+'; '+cookie,token],['qabs_staging_session=synthetic-session-b; '+cookie,token]]) assert.equal((await send(c,t)).status, 403);
});
