import assert from 'node:assert/strict';
import test from 'node:test';
import { currentUser, hashPassword, logOut, normalizeEmail, parseCookies, sessionCookie, sha256, validateCredentials, verifyPassword } from '../../workers/isolated-staging/auth.mjs';

test('normalizes email and validates minimum password length', () => {
  assert.equal(normalizeEmail('  Test@Example.COM '), 'test@example.com');
  assert.equal(validateCredentials('test@example.com', 'short').ok, false);
  assert.equal(validateCredentials('test@example.com', 'correct horse battery').ok, true);
});

test('rejects malformed credentials without account enumeration', () => {
  assert.deepEqual(validateCredentials('not-an-email', 'correct horse battery'), { ok: false, error: 'INVALID_EMAIL' });
});

test('hashes and verifies passwords without storing plaintext', async () => {
  const hash = await hashPassword('correct horse battery');
  assert.match(hash, /^pbkdf2\$100000\$/);
  assert.equal(hash.includes('correct horse battery'), false);
  assert.equal(await verifyPassword('correct horse battery', hash), true);
  assert.equal(await verifyPassword('wrong password', hash), false);
});

test('parses cookies and emits a secure session cookie', () => {
  assert.equal(parseCookies('a=1; qabs_staging_session=abc%3D; x=y').qabs_staging_session, 'abc=');
  assert.match(sessionCookie('abc'), /HttpOnly/);
  assert.match(sessionCookie('abc'), /Secure/);
  assert.match(sessionCookie('abc'), /SameSite=Lax/);
});


test('malformed percent-encoded cookies do not throw or create a session', () => {
  assert.deepEqual(parseCookies('qabs_staging_session=%ZZ'), {});
  assert.deepEqual(parseCookies('bad=%; a=1; qabs_staging_session=abc%3D'), {a:'1', qabs_staging_session:'abc='});
  assert.deepEqual(parseCookies('qabs_staging_session=%E0%A4%A'), {});
  assert.equal(parseCookies('a=one=two').a, 'one=two');
});


test('malformed session fails closed without accessing the database', async () => {
  const db = new Proxy({}, { get() { throw new Error('unexpected database access'); } });
  const request = new Request('https://staging.example.test/', { headers: { cookie: 'qabs_staging_session=%ZZ' } });
  assert.equal(await currentUser(db, request), null);
  const result = await logOut(db, request);
  assert.equal(result.status, 200);
  assert.match(result.cookie, /Max-Age=0/);
});

test('valid session still resolves and logs out with a malformed unrelated cookie', async () => {
  const calls = [];
  const row = { id: 'usr_test', email: 'synthetic@example.test', role: 'customer' };
  const db = { prepare(sql) {
    const entry = { sql, args: [] };
    calls.push(entry);
    return { bind(...args) { entry.args = args; return this; },
      async run() { return {}; },
      async first() { return sql.startsWith('SELECT u.id') ? row : null; } };
  } };
  const request = new Request('https://staging.example.test/', { headers: { cookie: 'bad=%ZZ; qabs_staging_session=synthetic%3Dtoken' } });
  assert.deepEqual(await currentUser(db, request), row);
  const lookup = calls.find(call => call.sql.startsWith('SELECT u.id'));
  assert.equal(lookup.args[0], await sha256('synthetic=token'));
  assert.equal((await logOut(db, request)).status, 200);
  const deletion = calls.find(call => call.sql.startsWith('DELETE FROM staging_sessions'));
  assert.equal(deletion.args[0], await sha256('synthetic=token'));
});
