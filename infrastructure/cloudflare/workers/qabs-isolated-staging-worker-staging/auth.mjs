const encoder = new TextEncoder();
const SESSION_TTL_SECONDS = 60 * 60 * 24;
const PASSWORD_ITERATIONS = 100000;
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export const AUTH_SCHEMA = `
CREATE TABLE IF NOT EXISTS staging_users (
  id TEXT PRIMARY KEY,
  email TEXT NOT NULL UNIQUE,
  password_hash TEXT NOT NULL,
  role TEXT NOT NULL DEFAULT 'customer',
  created_at TEXT NOT NULL
);
CREATE TABLE IF NOT EXISTS staging_sessions (
  token_hash TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES staging_users(id) ON DELETE CASCADE,
  expires_at INTEGER NOT NULL,
  created_at TEXT NOT NULL
);
CREATE INDEX IF NOT EXISTS idx_staging_sessions_expiry ON staging_sessions(expires_at);
CREATE TABLE IF NOT EXISTS staging_user_role_grants (
  grant_id TEXT PRIMARY KEY,
  user_id TEXT NOT NULL REFERENCES staging_users(id) ON DELETE CASCADE,
  role TEXT NOT NULL CHECK(role IN ('customer', 'admin', 'super_admin', 'support_agent', 'compliance_officer')),
  granted_by TEXT REFERENCES staging_users(id) ON DELETE RESTRICT,
  granted_at TEXT NOT NULL,
  revoked_by TEXT REFERENCES staging_users(id) ON DELETE RESTRICT,
  revoked_at TEXT,
  reason TEXT NOT NULL
);
CREATE UNIQUE INDEX IF NOT EXISTS idx_staging_active_user_role
  ON staging_user_role_grants(user_id, role) WHERE revoked_at IS NULL;
CREATE INDEX IF NOT EXISTS idx_staging_role_grants_user
  ON staging_user_role_grants(user_id, granted_at DESC);
CREATE TABLE IF NOT EXISTS staging_auth_rate_limits (
  rate_key TEXT PRIMARY KEY,
  window_started_at INTEGER NOT NULL,
  attempts INTEGER NOT NULL
);
`;

function bytesToBase64Url(bytes) {
  let binary = '';
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return btoa(binary).replaceAll('+', '-').replaceAll('/', '_').replaceAll('=', '');
}
function base64UrlToBytes(value) {
  const padded = value.replaceAll('-', '+').replaceAll('_', '/') + '='.repeat((4 - value.length % 4) % 4);
  const binary = atob(padded);
  return Uint8Array.from(binary, char => char.charCodeAt(0));
}

export function normalizeEmail(value) {
  return typeof value === 'string' ? value.trim().toLowerCase() : '';
}

export function validateCredentials(email, password) {
  const normalizedEmail = normalizeEmail(email);
  if (!EMAIL_RE.test(normalizedEmail)) return { ok: false, error: 'INVALID_EMAIL' };
  if (typeof password !== 'string' || password.length < 12 || password.length > 128) return { ok: false, error: 'INVALID_PASSWORD' };
  return { ok: true, email: normalizedEmail };
}

export function parseCookies(header = '') {
  const cookies = {};
  for (const part of header.split(';')) {
    const separator = part.indexOf('=');
    if (separator < 1) continue;
    const key = part.slice(0, separator).trim();
    try { cookies[key] = decodeURIComponent(part.slice(separator + 1).trim()); }
    catch { /* Reject malformed cookies instead of failing the request. */ }
  }
  return cookies;
}

export function sessionCookie(token, maxAge = SESSION_TTL_SECONDS) {
  return `qabs_staging_session=${encodeURIComponent(token)}; Max-Age=${maxAge}; Path=/; HttpOnly; Secure; SameSite=Lax`;
}

export async function sha256(value) {
  const digest = await crypto.subtle.digest('SHA-256', encoder.encode(value));
  return bytesToBase64Url(new Uint8Array(digest));
}

export async function hashPassword(password, salt = crypto.getRandomValues(new Uint8Array(16))) {
  const key = await crypto.subtle.importKey('raw', encoder.encode(password), 'PBKDF2', false, ['deriveBits']);
  const bits = await crypto.subtle.deriveBits({ name: 'PBKDF2', salt, iterations: PASSWORD_ITERATIONS, hash: 'SHA-256' }, key, 256);
  return `pbkdf2$${PASSWORD_ITERATIONS}$${bytesToBase64Url(salt)}$${bytesToBase64Url(new Uint8Array(bits))}`;
}

export async function verifyPassword(password, stored) {
  const [algorithm, iterations, saltText, digestText] = String(stored).split('$');
  if (algorithm !== 'pbkdf2' || iterations !== String(PASSWORD_ITERATIONS) || !saltText || !digestText) return false;
  const candidate = await hashPassword(password, base64UrlToBytes(saltText));
  if (candidate.length !== stored.length) return false;
  let difference = 0;
  for (let i = 0; i < candidate.length; i++) difference |= candidate.charCodeAt(i) ^ stored.charCodeAt(i);
  return difference === 0;
}

function randomId(prefix) {
  const bytes = crypto.getRandomValues(new Uint8Array(18));
  return `${prefix}_${bytesToBase64Url(bytes)}`;
}

async function ensureSchema(db) {
  for (const statement of AUTH_SCHEMA.split(';').map(sql => sql.trim()).filter(Boolean)) await db.prepare(statement).run();
  // Existing isolated-preview accounts receive customer access only.
  // Legacy role strings are never promoted into administrative grants.
  await db.prepare(`
    INSERT OR IGNORE INTO staging_user_role_grants
      (grant_id, user_id, role, granted_by, granted_at, revoked_by, revoked_at, reason)
    SELECT 'legacy_customer_' || id, id, 'customer', NULL, created_at, NULL, NULL, 'safe customer-role backfill'
    FROM staging_users
  `).run();
}

async function userView(db, row) {
  if (!row) return null;
  const result = await db.prepare(
    "SELECT role FROM staging_user_role_grants WHERE user_id = ?1 AND revoked_at IS NULL ORDER BY CASE role WHEN 'super_admin' THEN 1 WHEN 'admin' THEN 2 WHEN 'support_agent' THEN 3 WHEN 'compliance_officer' THEN 4 ELSE 5 END"
  ).bind(row.id).all();
  const roles = (result.results || []).map(item => item.role);
  // Keep the legacy single-role field during the migration period.
  const role = roles.includes('super_admin') ? 'super_admin'
    : roles.includes('admin') ? 'admin'
    : roles.includes('support_agent') ? 'support_agent'
    : roles.includes('compliance_officer') ? 'compliance_officer'
    : 'customer';
  return { id: row.id, email: row.email, role, roles };
}

export async function signUp(db, email, password) {
  const checked = validateCredentials(email, password);
  if (!checked.ok) return { status: 400, body: { error: checked.error } };
  await ensureSchema(db);
  const existing = await db.prepare('SELECT id FROM staging_users WHERE email = ?1').bind(checked.email).first();
  if (existing) return { status: 409, body: { error: 'ACCOUNT_EXISTS' } };
  const user = { id: randomId('usr'), email: checked.email, role: 'customer', createdAt: new Date().toISOString() };
  const passwordHash = await hashPassword(password);
  try {
    // D1 batch keeps account creation and the initial least-privilege grant atomic.
    await db.batch([
      db.prepare('INSERT INTO staging_users (id, email, password_hash, role, created_at) VALUES (?1, ?2, ?3, ?4, ?5)').bind(user.id, user.email, passwordHash, user.role, user.createdAt),
      db.prepare(`
        INSERT INTO staging_user_role_grants
          (grant_id, user_id, role, granted_by, granted_at, revoked_by, revoked_at, reason)
        VALUES (?1, ?2, 'customer', NULL, ?3, NULL, NULL, 'initial customer registration')
      `).bind(randomId('rgr'), user.id, user.createdAt)
    ]);
  } catch (error) {
    if (String(error?.message || error).toLowerCase().includes('unique')) return { status: 409, body: { error: 'ACCOUNT_EXISTS' } };
    throw error;
  }
  return createSession(db, user);
}

export async function logIn(db, email, password) {
  const checked = validateCredentials(email, password);
  if (!checked.ok) return { status: 401, body: { error: 'INVALID_CREDENTIALS' } };
  await ensureSchema(db);
  const row = await db.prepare('SELECT id, email, password_hash, role FROM staging_users WHERE email = ?1').bind(checked.email).first();
  // Do comparable password-derivation work when the account does not exist.
  if (!row) {
    await hashPassword(password, new Uint8Array(16));
    return { status: 401, body: { error: 'INVALID_CREDENTIALS' } };
  }
  if (!(await verifyPassword(password, row.password_hash))) return { status: 401, body: { error: 'INVALID_CREDENTIALS' } };
  return createSession(db, row);
}

async function createSession(db, user) {
  const tokenBytes = crypto.getRandomValues(new Uint8Array(32));
  const token = bytesToBase64Url(tokenBytes);
  const tokenHash = await sha256(token);
  const now = Math.floor(Date.now() / 1000);
  await db.prepare('INSERT INTO staging_sessions (token_hash, user_id, expires_at, created_at) VALUES (?1, ?2, ?3, ?4)').bind(tokenHash, user.id, now + SESSION_TTL_SECONDS, new Date().toISOString()).run();
  return { status: 200, body: { ok: true, user: await userView(db, user) }, cookie: sessionCookie(token) };
}

const AUTH_UPSTREAM = 'https://qabs-auth-staging-20261115.qabs1store.workers.dev';

async function upstreamUser(request) {
  const remoteToken = parseCookies(request.headers.get('cookie') || '')['__Host-qabs_session'];
  if (!remoteToken) return null;
  try {
    const headers = new Headers({
      cookie: `__Host-qabs_session=${encodeURIComponent(remoteToken)}`,
      origin: 'https://staging.qabs1.store'
    });
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 5000);
    let response;
    try {
      response = await fetch(`${AUTH_UPSTREAM}/api/v1/auth/me`, { method: 'GET', headers, signal: controller.signal });
    } finally {
      clearTimeout(timeout);
    }
    if (!response.ok) return null;
    const payload = await response.json();
    const remote = payload?.user;
    const email = normalizeEmail(remote?.email);
    if (!remote?.id || !email) return null;
    return { id: String(remote.id), email, role: String(remote.role || 'customer') };
  } catch {
    return null;
  }
}

async function localUserForUpstream(db, remote) {
  let row;
  try {
    row = await db.prepare('SELECT id, email, role FROM staging_users WHERE email = ?1').bind(remote.email).first();
  } catch {
    // Initialize the isolated auth schema only on first use; do not run DDL on every request.
    await ensureSchema(db);
    row = await db.prepare('SELECT id, email, role FROM staging_users WHERE email = ?1').bind(remote.email).first();
  }
  if (!row) {
    const id = randomId('usr');
    const createdAt = new Date().toISOString();
    try {
      await db.batch([
        db.prepare("INSERT INTO staging_users (id, email, password_hash, role, created_at) VALUES (?1, ?2, ?3, 'customer', ?4)").bind(id, remote.email, `external$${randomId('hash')}`, createdAt),
        db.prepare("INSERT OR IGNORE INTO staging_user_role_grants (grant_id, user_id, role, granted_by, granted_at, revoked_by, revoked_at, reason) VALUES (?1, ?2, 'customer', NULL, ?3, NULL, NULL, 'upstream auth compatibility mapping')").bind(randomId('rgr'), id, createdAt)
      ]);
    } catch (error) {
      if (!String(error?.message || error).toLowerCase().includes('unique')) throw error;
    }
    row = await db.prepare('SELECT id, email, role FROM staging_users WHERE email = ?1').bind(remote.email).first();
  }
  return userView(db, row);
}

export async function currentUser(db, request) {
  const token = parseCookies(request.headers.get('cookie') || '').qabs_staging_session;
  if (token) {
    await ensureSchema(db);
    const tokenHash = await sha256(token);
    const now = Math.floor(Date.now() / 1000);
    const row = await db.prepare('SELECT u.id, u.email, u.role FROM staging_sessions s JOIN staging_users u ON u.id = s.user_id WHERE s.token_hash = ?1 AND s.expires_at > ?2').bind(tokenHash, now).first();
    if (row) return userView(db, row);
  }
  const remote = await upstreamUser(request);
  return remote ? localUserForUpstream(db, remote) : null;
}

export async function logOut(db, request) {
  const token = parseCookies(request.headers.get('cookie') || '').qabs_staging_session;
  if (token) {
    await ensureSchema(db);
    await db.prepare('DELETE FROM staging_sessions WHERE token_hash = ?1').bind(await sha256(token)).run();
  }
  return { status: 200, body: { ok: true }, cookie: sessionCookie('', 0) };
}


/**
 * Atomically consumes one authentication attempt in both an email and an IP
 * bucket. Only SHA-256 digests are stored; raw email addresses and IPs are not
 * persisted in the rate-limit table.
 */
export async function consumeAuthRateLimit(db, request, action, email) {
  await ensureSchema(db);
  const now = Math.floor(Date.now() / 1000);
  const windowSeconds = 15 * 60;
  const maxAttempts = 5;
  const normalizedEmail = normalizeEmail(email);
  const ip = request.headers.get('cf-connecting-ip') || 'unknown';
  const keys = [
    await sha256(`email:${action}:${normalizedEmail}`),
    await sha256(`ip:${action}:${ip}`)
  ];
  let retryAfter = 0;
  for (const rateKey of keys) {
    const row = await db.prepare(`
      INSERT INTO staging_auth_rate_limits (rate_key, window_started_at, attempts)
      VALUES (?1, ?2, 1)
      ON CONFLICT(rate_key) DO UPDATE SET
        attempts = CASE
          WHEN staging_auth_rate_limits.window_started_at <= ?3 THEN 1
          ELSE staging_auth_rate_limits.attempts + 1
        END,
        window_started_at = CASE
          WHEN staging_auth_rate_limits.window_started_at <= ?3 THEN ?2
          ELSE staging_auth_rate_limits.window_started_at
        END
      RETURNING attempts, window_started_at
    `).bind(rateKey, now, now - windowSeconds).first();
    if (row && row.attempts > maxAttempts) {
      retryAfter = Math.max(retryAfter, windowSeconds - (now - row.window_started_at));
    }
  }
  return { allowed: retryAfter === 0, retryAfter };
}
