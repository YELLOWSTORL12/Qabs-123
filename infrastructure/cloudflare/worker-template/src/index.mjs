const encoder = new TextEncoder();
const PASSWORD_ITERATIONS = 100000;
const SESSION_TTL_SECONDS = 60 * 60 * 24 * 7;
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

function base64url(bytes) {
  let binary = '';
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return btoa(binary).replaceAll('+', '-').replaceAll('/', '_').replaceAll('=', '');
}
function fromBase64url(value) {
  const padded = value.replaceAll('-', '+').replaceAll('_', '/') + '='.repeat((4 - value.length % 4) % 4);
  return Uint8Array.from(atob(padded), char => char.charCodeAt(0));
}
function randomToken(bytes = 32) { return base64url(crypto.getRandomValues(new Uint8Array(bytes))); }
async function sha256(value) { return base64url(new Uint8Array(await crypto.subtle.digest('SHA-256', encoder.encode(value)))); }
export function normalizeEmail(value) {
  if (typeof value !== 'string') return '';
  const email = value.trim().toLowerCase();
  return email.length <= 254 && EMAIL_RE.test(email) ? email : '';
}
export function validateRegistration(data) {
  if (!data || typeof data !== 'object' || Array.isArray(data)) return { ok: false, error: 'invalid_json' };
  const email = normalizeEmail(data.email);
  const displayName = typeof data.displayName === 'string' ? data.displayName.trim() : '';
  const businessName = data.businessName == null ? null : typeof data.businessName === 'string' ? data.businessName.trim() : undefined;
  const password = typeof data.password === 'string' ? data.password : '';
  if (!email || displayName.length < 2 || displayName.length > 100 || password.length < 12 || password.length > 128 || businessName === undefined || (businessName !== null && businessName.length > 120)) return { ok: false, error: 'invalid_registration_input' };
  if (data.businessType !== undefined && data.businessType !== 'individual') return { ok: false, error: 'unsupported_business_type' };
  return { ok: true, email, displayName, businessName, businessType: 'individual', password };
}
export async function hashPassword(password, salt = crypto.getRandomValues(new Uint8Array(16))) {
  const key = await crypto.subtle.importKey('raw', encoder.encode(password), 'PBKDF2', false, ['deriveBits']);
  const bits = await crypto.subtle.deriveBits({ name: 'PBKDF2', hash: 'SHA-256', salt, iterations: PASSWORD_ITERATIONS }, key, 256);
  return `pbkdf2-sha256$${PASSWORD_ITERATIONS}$${base64url(salt)}$${base64url(new Uint8Array(bits))}`;
}
export async function verifyPassword(password, stored) {
  const [scheme, iterations, salt, expected] = String(stored || '').split('$');
  if (scheme !== 'pbkdf2-sha256' || Number(iterations) !== PASSWORD_ITERATIONS || !salt || !expected) return false;
  try {
    const candidate = await hashPassword(password, fromBase64url(salt));
    const expectedValue = `pbkdf2-sha256$${iterations}$${salt}$${expected}`;
    if (candidate.length !== expectedValue.length) return false;
    let mismatch = 0;
    for (let index = 0; index < candidate.length; index++) mismatch |= candidate.charCodeAt(index) ^ expectedValue.charCodeAt(index);
    return mismatch === 0;
  } catch { return false; }
}
function json(body, status = 200, headers = {}) {
  return new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json; charset=utf-8', 'Cache-Control': 'no-store', 'X-Content-Type-Options': 'nosniff', 'X-Frame-Options': 'DENY', 'Referrer-Policy': 'no-referrer', ...headers } });
}
function cookieName(env) {
  const value = env.SESSION_COOKIE_NAME || 'qabs_preview_session';
  return /^[A-Za-z0-9_-]{1,64}$/.test(value) ? value : 'qabs_preview_session';
}
export function sessionCookie(token, env, maxAge = SESSION_TTL_SECONDS) {
  return `${cookieName(env)}=${token}; Path=/; Max-Age=${maxAge}; Secure; HttpOnly; SameSite=Lax`;
}
function getCookie(request, name) {
  for (const part of (request.headers.get('Cookie') || '').split(';')) {
    const index = part.indexOf('=');
    if (index > 0 && part.slice(0, index).trim() === name) return part.slice(index + 1).trim();
  }
  return '';
}
function originAllowed(request, env) {
  const origin = request.headers.get('Origin');
  if (!origin) return false;
  try { return new URL(origin).origin === new URL(env.APP_ORIGIN || request.url).origin; }
  catch { return false; }
}
async function readJson(request, maxBytes = 8192) {
  const raw = await request.text();
  if (encoder.encode(raw).byteLength > maxBytes) return null;
  try { const value = JSON.parse(raw); return value && typeof value === 'object' && !Array.isArray(value) ? value : null; }
  catch { return null; }
}
async function rateLimit(db, key, limit, windowSeconds = 900) {
  const now = Math.floor(Date.now() / 1000);
  const keyHash = await sha256(key);
  const row = await db.prepare(`
    INSERT INTO auth_rate_limits(key_hash, window_started_at, attempts) VALUES(?,?,1)
    ON CONFLICT(key_hash) DO UPDATE SET
      attempts = CASE WHEN window_started_at <= ? THEN 1 ELSE attempts + 1 END,
      window_started_at = CASE WHEN window_started_at <= ? THEN excluded.window_started_at ELSE window_started_at END
    RETURNING attempts
  `).bind(keyHash, now, now - windowSeconds, now - windowSeconds).first();
  return Number(row?.attempts || 0) <= limit;
}
async function createSession(db, userId) {
  const token = randomToken();
  const csrfToken = randomToken(24);
  const id = crypto.randomUUID();
  const expiresAt = new Date(Date.now() + SESSION_TTL_SECONDS * 1000).toISOString();
  await db.prepare('INSERT INTO sessions(id,user_id,token_hash,csrf_token,expires_at) VALUES(?,?,?,?,?)').bind(id, userId, await sha256(token), csrfToken, expiresAt).run();
  return { token, csrfToken, expiresAt };
}
async function currentSession(request, env) {
  const token = getCookie(request, cookieName(env));
  if (!/^[A-Za-z0-9_-]{40,64}$/.test(token)) return null;
  const tokenHash = await sha256(token);
  return env.DB.prepare(`SELECT s.id AS session_id,s.csrf_token,s.expires_at,u.id,u.email,u.display_name,u.business_name,u.business_type,u.status,r.role_key AS role
    FROM sessions s JOIN users u ON u.id=s.user_id JOIN user_roles ur ON ur.user_id=u.id JOIN roles r ON r.id=ur.role_id
    WHERE s.token_hash=? AND s.revoked_at IS NULL AND s.expires_at>? AND u.status='active' AND r.role_key IN ('customer','owner','admin','staff','partner','store_owner','store_staff')
    ORDER BY CASE r.role_key WHEN 'owner' THEN 0 WHEN 'admin' THEN 1 ELSE 2 END LIMIT 1`).bind(tokenHash, new Date().toISOString()).first();
}
function profile(row) {
  return { id: row.id, email: row.email, displayName: row.display_name, businessName: row.business_name, businessType: row.business_type, role: row.role, csrfToken: row.csrf_token };
}
async function handleRegister(request, env) {
  if (!originAllowed(request, env)) return json({ error: 'origin_not_allowed' }, 403);
  // Fail closed: public signup stays disabled until email verification is implemented and tested.
  return json({ error: 'registration_disabled_until_email_verification' }, 503);
  if (!env.DB) return json({ error: 'auth_database_unavailable' }, 503);
  const data = await readJson(request);
  const valid = validateRegistration(data);
  if (!valid.ok) return json({ error: valid.error }, 400);
  const ip = request.headers.get('CF-Connecting-IP') || 'unknown';
  if (!await rateLimit(env.DB, `register:${valid.email}:${ip}`, 5, 3600)) return json({ error: 'too_many_attempts' }, 429);
  const passwordHash = await hashPassword(valid.password);
  const userId = crypto.randomUUID();
  try {
    await env.DB.batch([
      env.DB.prepare(`INSERT INTO users(id,email,password_hash,display_name,business_name,business_type,status) VALUES(?,?,?,?,?,?,'active')`).bind(userId, valid.email, passwordHash, valid.displayName, valid.businessName, valid.businessType),
      env.DB.prepare(`INSERT INTO user_roles(user_id,role_id) VALUES(?, 'role_customer')`).bind(userId),
      env.DB.prepare(`INSERT INTO audit_events(id,actor_user_id,action,resource_type,resource_id,outcome,metadata_json) VALUES(?,?,'auth.register','user',?,'success',?)`).bind(crypto.randomUUID(), userId, userId, JSON.stringify({ businessType: valid.businessType }))
    ]);
  } catch (error) {
    const message = String(error?.message || error);
    if (/UNIQUE constraint failed: users\.email/i.test(message)) return json({ error: 'email_unavailable' }, 409);
    throw error;
  }
  const session = await createSession(env.DB, userId);
  return json({ ok: true }, 201, { 'Set-Cookie': sessionCookie(session.token, env) });
}
async function handleLogin(request, env) {
  if (!originAllowed(request, env)) return json({ error: 'origin_not_allowed' }, 403);
  if (!env.DB) return json({ error: 'auth_database_unavailable' }, 503);
  const data = await readJson(request);
  const email = normalizeEmail(data?.email);
  const password = typeof data?.password === 'string' ? data.password : '';
  if (!email || !password || password.length > 128) return json({ error: 'invalid_credentials' }, 400);
  const ip = request.headers.get('CF-Connecting-IP') || 'unknown';
  if (!await rateLimit(env.DB, `login:${email}:${ip}`, 10, 900)) return json({ error: 'too_many_attempts' }, 429);
  const user = await env.DB.prepare("SELECT id,password_hash,status FROM users WHERE email=? COLLATE NOCASE").bind(email).first();
  if (!user || user.status !== 'active' || !await verifyPassword(password, user.password_hash)) return json({ error: 'invalid_credentials' }, 401);
  const session = await createSession(env.DB, user.id);
  await env.DB.prepare("INSERT INTO audit_events(id,actor_user_id,action,resource_type,resource_id,outcome) VALUES(?,?,'auth.login','user',?,'success')").bind(crypto.randomUUID(), user.id, user.id).run();
  return json({ ok: true }, 200, { 'Set-Cookie': sessionCookie(session.token, env) });
}
async function handleMe(request, env) {
  if (!env.DB) return json({ error: 'auth_database_unavailable' }, 503);
  const row = await currentSession(request, env);
  if (!row) return json({ error: 'authentication_required' }, 401);
  return json(profile(row));
}
async function handleLogout(request, env) {
  if (!originAllowed(request, env)) return json({ error: 'origin_not_allowed' }, 403);
  if (!env.DB) return json({ error: 'auth_database_unavailable' }, 503);
  const row = await currentSession(request, env);
  if (!row) return json({ ok: true }, 200, { 'Set-Cookie': sessionCookie('', env, 0) });
  if (request.headers.get('X-CSRF-Token') !== row.csrf_token) return json({ error: 'csrf_rejected' }, 403);
  await env.DB.prepare('UPDATE sessions SET revoked_at=? WHERE id=? AND revoked_at IS NULL').bind(new Date().toISOString(), row.session_id).run();
  return json({ ok: true }, 200, { 'Set-Cookie': sessionCookie('', env, 0) });
}
export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    if (request.method === 'OPTIONS') return new Response(null, { status: 204, headers: { 'Allow': 'GET, POST, OPTIONS', 'Cache-Control': 'no-store' } });
    if (url.pathname === '/health' && request.method === 'GET') return json({ service: 'QABS Preview Auth API', environment: env.APP_ENV || 'preview', productionReady: false });
    if (!url.pathname.startsWith('/studio/api/')) return json({ error: 'not_found' }, 404);
    const path = url.pathname.slice('/studio/api'.length);
    if (request.method === 'POST' && path === '/auth/register') return handleRegister(request, env);
    if (request.method === 'POST' && path === '/auth/login') return handleLogin(request, env);
    if (request.method === 'GET' && path === '/me') return handleMe(request, env);
    if (request.method === 'POST' && path === '/auth/logout') return handleLogout(request, env);
    if (request.method === 'POST' && path === '/auth/password/forgot') return json({ error: 'password_recovery_not_configured' }, 503);
    if (request.method === 'POST' && path === '/auth/password/reset') return json({ error: 'password_recovery_not_configured' }, 503);
    return json({ error: 'not_found' }, 404);
  }
};
