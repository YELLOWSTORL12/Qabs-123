import test from 'node:test';
import assert from 'node:assert/strict';
import worker, { hashPassword } from '../infrastructure/cloudflare/worker-template/src/index.mjs';

const APP_ORIGIN = 'https://preview.example.test';
const attackerPassword = 'attacker-selected-password-123';
const mailboxPassword = 'mailbox-chosen-password-456';

async function tokenHash(value) {
  const digest = new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(value)));
  let binary = '';
  for (const byte of digest) binary += String.fromCharCode(byte);
  return btoa(binary).replaceAll('+', '-').replaceAll('/', '_').replaceAll('=', '');
}

function makeDb(initialToken) {
  const state = {
    user: { id: 'pending-user-1', email: 'owner@example.test', password_hash: 'attacker-hash', status: 'pending' },
    tokens: [{ id: 'verify-token-1', user_id: 'pending-user-1', purpose: 'email_verification', token_hash: initialToken.hash, expires_at: new Date(Date.now() + 60000).toISOString(), consumed_at: null, invalidated_at: null }],
    sessions: []
  };
  const statement = (sql) => ({
    sql,
    values: [],
    bind(...values) { this.values = values; return this; },
    async first() {
      if (sql.includes('INSERT INTO auth_rate_limits')) return { attempts: 1 };
      if (sql.includes('SELECT id,password_hash,status FROM users')) return state.user;
      return null;
    },
    async run() {
      if (sql.includes('INSERT INTO auth_action_tokens')) {
        const [id, userId, purpose, hash, expiresAt] = this.values;
        state.tokens.push({ id, user_id: userId, purpose, token_hash: hash, expires_at: expiresAt, consumed_at: null, invalidated_at: null });
      } else if (sql.includes('UPDATE auth_action_tokens SET invalidated_at')) {
        const [when, id] = this.values;
        const token = state.tokens.find(item => item.id === id);
        if (token) token.invalidated_at = when;
      } else if (sql.includes('INSERT INTO sessions')) {
        state.sessions.push({ id: this.values[0], user_id: this.values[1], revoked_at: null });
      }
      return { success: true };
    }
  });
  return {
    state,
    prepare: statement,
    async batch(statements) {
      const first = statements[0];
      if (first.sql.includes("UPDATE users SET password_hash=?,status='active'")) {
        const [passwordHash, verifiedAt, updatedAt, hash, now] = first.values;
        const token = state.tokens.find(item => item.token_hash === hash && item.purpose === 'email_verification' && !item.consumed_at && !item.invalidated_at && item.expires_at > now);
        if (!token || state.user.status !== 'pending') return [{ results: [] }, { results: [] }];
        state.user.password_hash = passwordHash;
        state.user.status = 'active';
        state.user.email_verified_at = verifiedAt;
        const consume = statements[1];
        const verifyToken = state.tokens.find(item => item.token_hash === consume.values[1]);
        if (verifyToken) verifyToken.consumed_at = consume.values[0];
        return [{ results: [{ id: state.user.id, email: state.user.email }] }, { results: [] }];
      }
      if (first.sql.includes("UPDATE users SET password_hash=?")) {
        const [passwordHash, updatedAt, hash, now] = first.values;
        const token = state.tokens.find(item => item.token_hash === hash && item.purpose === 'password_reset' && !item.consumed_at && !item.invalidated_at && item.expires_at > now);
        if (!token || state.user.status !== 'active') return [{ results: [] }, ...statements.slice(1).map(() => ({ results: [] }))];
        state.user.password_hash = passwordHash;
        const consume = statements.find(item => item.sql.includes('UPDATE auth_action_tokens SET consumed_at=?'));
        if (consume) {
          const resetToken = state.tokens.find(item => item.token_hash === consume.values[1]);
          if (resetToken) resetToken.consumed_at = consume.values[0];
        }
        return [{ results: [{ id: state.user.id }] }, ...statements.slice(1).map(() => ({ results: [] }))];
      }
      return statements.map(() => ({ results: [] }));
    }
  };
}

function post(path, body) {
  return new Request(`https://preview.example.test/studio/api${path}`, {
    method: 'POST',
    headers: { Origin: APP_ORIGIN, 'Content-Type': 'application/json' },
    body: JSON.stringify(body)
  });
}

test('mailbox verification discards the pre-verification password and requires a fresh mailbox-controlled password', async () => {
  const verificationToken = 'a'.repeat(64);
  const db = makeDb({ hash: await tokenHash(verificationToken) });
  const attackerHash = await hashPassword(attackerPassword);
  db.state.user.password_hash = attackerHash;
  const originalFetch = globalThis.fetch;
  const sentEmails = [];
  globalThis.fetch = async (_url, options) => {
    sentEmails.push(JSON.parse(options.body));
    return new Response(JSON.stringify({ id: 'resend-test-message' }), { status: 200, headers: { 'Content-Type': 'application/json' } });
  };
  const env = {
    APP_ORIGIN,
    DB: db,
    RESEND_API_KEY: 're_test_placeholder',
    MAIL_FROM: 'noreply@example.test'
  };

  try {
    const verified = await worker.fetch(post('/auth/verify-email', { token: verificationToken }), env);
    assert.equal(verified.status, 200);
    const verifyBody = await verified.json();
    assert.equal(verifyBody.passwordSetupEmailSent, true);
    assert.equal(db.state.user.status, 'active');
    assert.notEqual(db.state.user.password_hash, attackerHash);
    assert.equal(sentEmails.length, 1);

    const setupUrl = sentEmails[0].text.match(/https?:\/\/[^\s]+/)[0];
    const setupToken = setupUrl.match(/#\/reset-password\/([a-f0-9]{64})/)[1];

    const attackerLogin = await worker.fetch(post('/auth/login', { email: db.state.user.email, password: attackerPassword }), env);
    assert.equal(attackerLogin.status, 401);

    const reset = await worker.fetch(post('/auth/password/reset', { token: setupToken, password: mailboxPassword }), env);
    assert.equal(reset.status, 200);

    const replay = await worker.fetch(post('/auth/password/reset', { token: setupToken, password: 'another-password-789' }), env);
    assert.equal(replay.status, 400);

    const oldPasswordLogin = await worker.fetch(post('/auth/login', { email: db.state.user.email, password: attackerPassword }), env);
    assert.equal(oldPasswordLogin.status, 401);

    const mailboxLogin = await worker.fetch(post('/auth/login', { email: db.state.user.email, password: mailboxPassword }), env);
    assert.equal(mailboxLogin.status, 200);
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test('expired verification token cannot activate a pending account or send a setup email', async () => {
  const token = 'b'.repeat(64);
  const db = makeDb({ hash: await tokenHash(token) });
  const attackerHash = await hashPassword(attackerPassword);
  db.state.user.password_hash = attackerHash;
  db.state.tokens[0].expires_at = new Date(Date.now() - 60000).toISOString();
  const previousFetch = globalThis.fetch;
  let sends = 0;
  globalThis.fetch = async () => { sends++; return Response.json({ id: 'test-message' }); };
  try {
    const env = { APP_ORIGIN, DB: db, RESEND_API_KEY: 're_test_placeholder', MAIL_FROM: 'noreply@example.test' };
    const response = await worker.fetch(post('/auth/verify-email', { token }), env);
    assert.equal(response.status, 400);
    assert.equal(db.state.user.status, 'pending');
    assert.equal(db.state.user.password_hash, attackerHash);
    assert.equal(sends, 0);
  } finally { globalThis.fetch = previousFetch; }
});

test('mail delivery failure invalidates the setup token and leaves the old password unusable', async () => {
  const token = 'c'.repeat(64);
  const db = makeDb({ hash: await tokenHash(token) });
  const attackerHash = await hashPassword(attackerPassword);
  db.state.user.password_hash = attackerHash;
  const previousFetch = globalThis.fetch;
  let setupToken = '';
  globalThis.fetch = async (_url, options) => {
    const email = JSON.parse(options.body);
    setupToken = email.text.match(/#\/reset-password\/([a-f0-9]{64})/)[1];
    return new Response('unavailable', { status: 503 });
  };
  try {
    const env = { APP_ORIGIN, DB: db, RESEND_API_KEY: 're_test_placeholder', MAIL_FROM: 'noreply@example.test' };
    const response = await worker.fetch(post('/auth/verify-email', { token }), env);
    assert.equal(response.status, 202);
    assert.equal((await response.json()).passwordSetupEmailSent, false);
    assert.equal(db.state.user.status, 'active');
    assert.notEqual(db.state.user.password_hash, attackerHash);
    const setup = db.state.tokens.find(x => x.purpose === 'password_reset');
    assert.ok(setup?.invalidated_at);
    assert.equal((await worker.fetch(post('/auth/login', { email: db.state.user.email, password: attackerPassword }), env)).status, 401);
    assert.equal((await worker.fetch(post('/auth/password/reset', { token: setupToken, password: mailboxPassword }), env)).status, 400);
    assert.equal((await worker.fetch(post('/auth/verify-email', { token }), env)).status, 400);
  } finally { globalThis.fetch = previousFetch; }
});

test('missing email configuration cannot activate the pending account', async () => {
  const token = 'd'.repeat(64);
  const db = makeDb({ hash: await tokenHash(token) });
  const attackerHash = await hashPassword(attackerPassword);
  db.state.user.password_hash = attackerHash;
  const response = await worker.fetch(post('/auth/verify-email', { token }), { APP_ORIGIN, DB: db });
  assert.equal(response.status, 503);
  assert.equal(db.state.user.status, 'pending');
  assert.equal(db.state.tokens[0].consumed_at, null);
});
