// regression.mjs — isolated, in-memory, no network, no Cloudflare writes
// Tests the patched security.mjs and email-auth.mjs
import {DatabaseSync} from 'node:sqlite';
import assert from 'node:assert/strict';
import {secureIssue} from '../security.mjs';
import {emailAuth} from '../email-auth.mjs';
import {createHash, randomBytes} from 'node:crypto';

// ── helpers ──────────────────────────────────────────────────────────────────
const db = new DatabaseSync(':memory:');
db.exec(`
  CREATE TABLE users(id TEXT PRIMARY KEY, email TEXT UNIQUE,
    password_hash TEXT, salt TEXT, iterations INTEGER,
    role TEXT, email_verified INTEGER, created_at TEXT);
  CREATE TABLE account_mfa(user_id TEXT, enabled INTEGER, version INTEGER);
  CREATE TABLE sessions(hash TEXT, user_id TEXT, csrf TEXT, expires_at INTEGER);
  CREATE TABLE email_login_challenges(
    id TEXT, email TEXT, proof_hash TEXT, browser_hash TEXT,
    created_at INTEGER, expires_at INTEGER, attempts INTEGER, status TEXT);
  CREATE TABLE mfa_challenges(
    id TEXT PRIMARY KEY, user_id TEXT, type TEXT,
    created_at INTEGER, expires_at INTEGER, status TEXT);
`);

const DB = {
  prepare(sql) {
    const p = db.prepare(sql);
    return {
      bind(...args) {
        return {
          async first() { return p.get(...args) ?? null; },
          async run() { const r = p.run(...args); return { meta: { changes: Number(r.changes) } }; }
        };
      }
    };
  },
  async batch(statements) {
    // execute all statements in sequence inside a transaction (atomic like D1 batch)
    db.exec('BEGIN');
    try {
      const results = [];
      for (const stmt of statements) {
        // stmt is already a bound statement object from .bind()
        results.push(await stmt.run());
      }
      db.exec('COMMIT');
      return results;
    } catch(e) {
      db.exec('ROLLBACK');
      throw e;
    }
  }
};

const now  = () => Math.floor(Date.now() / 1000);
const hex  = b  => Buffer.from(b).toString('hex');
const hash = async s => createHash('sha256').update(s).digest('hex');
const json = (data, status = 200, headers = {}) =>
  Response.json(data, { status, headers });
const rand = () => randomBytes(32).toString('hex');
const fail = (s, status = 400) => { throw Object.assign(Error(s), { status }); };

const env = {
  DB,
  EMAIL_LOGIN_ENABLED:  'true',
  REGISTRATION_ENABLED: 'true',
  RESEND_API_KEY: 'local-synthetic-key',
  MAIL_FROM: 'test@example.invalid',
};

const h = {
  json, fail, keys: b => b, read: r => r.json(),
  text: s => s, hash, rate: async () => {}, rand,
  clock: now, issue: (e, id) => secureIssue(null, e, id, json),
  digest: async () => '', hex, stamp: () => '', ITER: 1,
};

let passed = 0;
async function test(name, fn) {
  try { await fn(); console.log(`  ✓ ${name}`); passed++; }
  catch(e) { console.error(`  ✗ ${name}\n    ${e.message}`); process.exitCode = 1; }
}

// ── seed ─────────────────────────────────────────────────────────────────────
db.prepare('INSERT INTO users VALUES(?,?,?,?,?,?,?,?)').run(
  'u-unverified', 'unverified@example.invalid',
  'attacker-hash', 'salt', 1, 'client', 0, ''
);
db.prepare('INSERT INTO users VALUES(?,?,?,?,?,?,?,?)').run(
  'u-verified', 'verified@example.invalid',
  'real-hash', 'salt', 1, 'client', 1, ''
);

console.log('\nRegression: patched security.mjs + email-auth.mjs\n');

// ── T1: unverified user must NOT get a session ────────────────────────────────
await test('T1: secureIssue rejects unverified user (401)', async () => {
  let res;
  try { res = await secureIssue(null, env, 'u-unverified', json); }
  catch(e) { res = json({ error: e.message }, e.status || 500); }
  assert.equal(res.status, 401,
    `expected 401, got ${res.status}: ${JSON.stringify(await res.clone().json())}`);
  const rows = db.prepare('SELECT count(*) AS n FROM sessions').get();
  assert.equal(rows.n, 0, 'no session row should exist');
});

// ── T2: verified user gets a session ─────────────────────────────────────────
await test('T2: secureIssue issues session for verified user', async () => {
  const res = await secureIssue(null, env, 'u-verified', json);
  assert.equal(res.status, 200);
  const n = db.prepare('SELECT count(*) AS n FROM sessions').get().n;
  assert.ok(n >= 1, 'session row must exist');
  db.exec('DELETE FROM sessions');
});

// ── T3: email-code flow: on verify, old sessions/challenges revoked,
//        password rotated, email_verified = 1
// ─────────────────────────────────────────────────────────────────────────────
await test('T3: email verify: revoke old sessions + rotate password', async () => {
  // plant a stale session for the unverified user
  db.prepare('INSERT INTO sessions VALUES(?,?,?,?)').run(
    'old-hash', 'u-unverified', 'csrf-old', now() + 3600
  );

  // intercept fetch (Resend), capture OTP
  let capturedBody = '';
  globalThis.fetch = async (url, opts) => {
    capturedBody = JSON.parse(opts.body).text ?? '';
    return new Response('', { status: 200 });
  };

  // start email challenge
  const startRes = await emailAuth(
    new Request('https://preview.example.invalid', {
      method: 'POST',
      body: JSON.stringify({ email: 'unverified@example.invalid' }),
    }),
    env, '/api/auth/email/start', h
  );
  assert.equal(startRes.status, 200, `start failed: ${await startRes.clone().text()}`);

  const { challenge_id } = await startRes.json();
  const code = capturedBody.match(/\b\d{8}\b/)?.[0];
  assert.ok(code, 'OTP not found in captured email body');

  const cookie = startRes.headers.get('set-cookie')?.split(';')[0] ?? '';

  // verify the code
  const verifyRes = await emailAuth(
    new Request('https://preview.example.invalid', {
      method: 'POST',
      headers: { cookie },
      body: JSON.stringify({ challenge_id, code }),
    }),
    env, '/api/auth/email/verify', h
  );
  assert.equal(verifyRes.status, 200, `verify failed: ${await verifyRes.clone().text()}`);

  const user = db.prepare(
    'SELECT email_verified, password_hash FROM users WHERE id=?'
  ).get('u-unverified');

  assert.equal(user.email_verified, 1, 'email_verified must be 1 after verify');
  assert.notEqual(user.password_hash, 'attacker-hash',
    'password_hash must be rotated away from attacker-set value');

  // old stale session must be gone
  const staleSess = db.prepare(
    'SELECT count(*) AS n FROM sessions WHERE hash=?'
  ).get('old-hash');
  assert.equal(staleSess.n, 0, 'stale session must be revoked after verify');

  db.exec('DELETE FROM sessions');
});

// ── T4: OTP reuse rejected ────────────────────────────────────────────────────
await test('T4: OTP cannot be reused after first verify', async () => {
  // The unverified-user is now verified from T3; re-seed a fresh unverified one
  try { db.prepare('DELETE FROM users WHERE id=?').run('u-unverified2'); } catch {}
  db.prepare('INSERT INTO users VALUES(?,?,?,?,?,?,?,?)').run(
    'u-unverified2', 'unverified2@example.invalid',
    'attacker-hash2', 'salt', 1, 'client', 0, ''
  );

  let capturedBody = '';
  globalThis.fetch = async (_url, opts) => {
    capturedBody = JSON.parse(opts.body).text ?? '';
    return new Response('', { status: 200 });
  };

  const startRes = await emailAuth(
    new Request('https://preview.example.invalid', {
      method: 'POST', body: JSON.stringify({ email: 'unverified2@example.invalid' }),
    }),
    env, '/api/auth/email/start', h
  );
  assert.equal(startRes.status, 200);
  const { challenge_id } = await startRes.json();
  const code = capturedBody.match(/\b\d{8}\b/)?.[0];
  assert.ok(code);
  const cookie = startRes.headers.get('set-cookie')?.split(';')[0] ?? '';

  const r1 = await emailAuth(
    new Request('https://preview.example.invalid', {
      method: 'POST', headers: { cookie },
      body: JSON.stringify({ challenge_id, code }),
    }),
    env, '/api/auth/email/verify', h
  );
  assert.equal(r1.status, 200);

  // attempt reuse
  let r2;
  try {
    r2 = await emailAuth(
      new Request('https://preview.example.invalid', {
        method: 'POST', headers: { cookie },
        body: JSON.stringify({ challenge_id, code }),
      }),
      env, '/api/auth/email/verify', h
    );
  } catch(e) { r2 = json({ error: e.message }, e.status || 500); }
  assert.ok(r2.status !== 200, `OTP reuse must not succeed; got ${r2.status}`);

  db.exec('DELETE FROM sessions');
});

// ── T5: verified user password unchanged by another account's verify ──────────
await test('T5: pre-existing verified user password untouched', async () => {
  const before = db.prepare(
    'SELECT password_hash FROM users WHERE id=?'
  ).get('u-verified').password_hash;
  assert.equal(before, 'real-hash',
    'verified user password_hash must still be real-hash');
});

// ── summary ───────────────────────────────────────────────────────────────────
console.log(`\n${passed} test(s) passed${process.exitCode ? ' — SOME FAILED' : ', all green'}\n`);
