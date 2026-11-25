import assert from 'node:assert/strict';
export async function issueCsrf(worker, env, sessionToken) {
  const session = `qabs_staging_session=${sessionToken}`;
  const response = await worker.fetch(new Request('https://staging.example.invalid/api/auth/csrf', {headers:{cookie:session}}), env);
  assert.equal(response.status, 200);
  const csrf = (await response.json()).csrfToken;
  const setCookie = response.headers.get('set-cookie');
  assert.match(setCookie, /HttpOnly/);
  return {csrf, cookie: session + '; ' + setCookie.split(';')[0]};
}
