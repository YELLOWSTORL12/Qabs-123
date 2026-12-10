import { SESSION_ROLE_KEYS, PRIVILEGED_REVIEWER_ROLES } from './rolePolicy.mjs';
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
function randomHexToken(bytes = 32) { return [...crypto.getRandomValues(new Uint8Array(bytes))].map(byte => byte.toString(16).padStart(2, '0')).join(''); }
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
    WHERE s.token_hash=? AND s.revoked_at IS NULL AND s.expires_at>? AND u.status='active' AND u.email_verified_at IS NOT NULL AND r.role_key IN (${SESSION_ROLE_KEYS.map(() => '?').join(',')})
    ORDER BY CASE r.role_key WHEN 'owner' THEN 0 WHEN 'admin' THEN 1 ELSE 2 END LIMIT 1`).bind(tokenHash, new Date().toISOString(), ...SESSION_ROLE_KEYS).first();
}

export function validateStoreDraft(data) {
  if (!data || typeof data !== 'object' || Array.isArray(data)) return { ok: false, error: 'invalid_json' };
  const name = typeof data.name === 'string' ? data.name.trim() : '';
  if (name.length < 2 || name.length > 100) return { ok: false, error: 'invalid_store_name' };
  return { ok: true, name };
}
async function mutationSession(request, env) {
  if (!originAllowed(request, env)) return { error: json({ error: 'origin_not_allowed' }, 403) };
  if (!env.DB) return { error: json({ error: 'auth_database_unavailable' }, 503) };
  const row = await currentSession(request, env);
  if (!row) return { error: json({ error: 'authentication_required' }, 401) };
  if (request.headers.get('X-CSRF-Token') !== row.csrf_token) return { error: json({ error: 'csrf_rejected' }, 403) };
  return { row };
}
async function handleListStoreDrafts(request, env) {
  if (!env.DB) return json({ error: 'auth_database_unavailable' }, 503);
  const row = await currentSession(request, env);
  if (!row) return json({ error: 'authentication_required' }, 401);
  const result = await env.DB.prepare(
    "SELECT id,name,slug,status,review_note,created_at,updated_at FROM stores WHERE owner_user_id=? ORDER BY updated_at DESC LIMIT 100"
  ).bind(row.id).all();
  return json({ stores: result.results || [] });
}
async function handleCreateStoreDraft(request, env) {
  const auth = await mutationSession(request, env);
  if (auth.error) return auth.error;
  const data = await readJson(request);
  const valid = validateStoreDraft(data);
  if (!valid.ok) return json({ error: valid.error }, 400);
  const id = crypto.randomUUID();
  const slugBase = valid.name.toLowerCase().normalize('NFKD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 48) || 'store';
  const slug = `${slugBase}-${randomToken(6).toLowerCase()}`;
  const now = new Date().toISOString();
  await env.DB.prepare(
    "INSERT INTO stores(id,owner_user_id,name,slug,status,created_at,updated_at) VALUES(?,?,?,?, 'draft',?,?)"
  ).bind(id, auth.row.id, valid.name, slug, now, now).run();
  await env.DB.prepare(
    "INSERT INTO audit_events(id,actor_user_id,action,resource_type,resource_id,outcome) VALUES(?,?,'store.draft.create','store',?,'success')"
  ).bind(crypto.randomUUID(), auth.row.id, id).run();
  return json({ store: { id, name: valid.name, slug, status: 'draft', created_at: now, updated_at: now } }, 201);
}
async function handleUpdateStoreDraft(request, env, storeId) {
  const auth = await mutationSession(request, env);
  if (auth.error) return auth.error;
  const data = await readJson(request);
  const valid = validateStoreDraft(data);
  if (!valid.ok) return json({ error: valid.error }, 400);
  const now = new Date().toISOString();
  const updated = await env.DB.prepare(
    "UPDATE stores SET name=?,updated_at=? WHERE id=? AND owner_user_id=? AND status IN ('draft','changes_requested') RETURNING id,name,slug,status,review_note,created_at,updated_at"
  ).bind(valid.name, now, storeId, auth.row.id).first();
  if (!updated) return json({ error: 'store_not_found_or_not_editable' }, 404);
  await env.DB.prepare(
    "INSERT INTO audit_events(id,actor_user_id,action,resource_type,resource_id,outcome) VALUES(?,?,'store.draft.update','store',?,'success')"
  ).bind(crypto.randomUUID(), auth.row.id, storeId).run();
  return json({ store: updated });
}
async function handleSubmitStoreDraft(request, env, storeId) {
  const auth = await mutationSession(request, env);
  if (auth.error) return auth.error;
  const now = new Date().toISOString();
  const updated = await env.DB.prepare(
    "UPDATE stores SET status='submitted',review_note=NULL,updated_at=? WHERE id=? AND owner_user_id=? AND status IN ('draft','changes_requested') RETURNING id,name,slug,status,created_at,updated_at"
  ).bind(now, storeId, auth.row.id).first();
  if (!updated) return json({ error: 'store_not_found_or_not_submittable' }, 404);
  await env.DB.prepare(
    "INSERT INTO audit_events(id,actor_user_id,action,resource_type,resource_id,outcome) VALUES(?,?,'store.draft.submit','store',?,'success')"
  ).bind(crypto.randomUUID(), auth.row.id, storeId).run();
  return json({ store: updated });
}
export function validateStoreReview(data) {
  if (!data || typeof data !== 'object' || Array.isArray(data)) return { ok: false, error: 'invalid_json' };
  const action = data.action;
  if (!['approve', 'request_changes', 'reject', 'suspend'].includes(action)) return { ok: false, error: 'invalid_review_action' };
  const note = data.note == null ? '' : typeof data.note === 'string' ? data.note.trim() : null;
  if (note === null || note.length > 1000) return { ok: false, error: 'invalid_review_note' };
  if (action === 'request_changes' && note.length < 3) return { ok: false, error: 'review_note_required' };
  if (action === 'reject' && note.length < 3) return { ok: false, error: 'review_note_required' };
  return { ok: true, action, note };
}
async function requireStoreReviewer(request, env) {
  const auth = await mutationSession(request, env);
  if (auth.error) return auth;
  if (!PRIVILEGED_REVIEWER_ROLES.includes(auth.row.role)) return { error: json({ error: 'store_review_forbidden' }, 403) };
  return auth;
}
async function handleStoreReviewQueue(request, env) {
  if (!env.DB) return json({ error: 'auth_database_unavailable' }, 503);
  const row = await currentSession(request, env);
  if (!row) return json({ error: 'authentication_required' }, 401);
  if (!PRIVILEGED_REVIEWER_ROLES.includes(row.role)) return json({ error: 'store_review_forbidden' }, 403);
  const result = await env.DB.prepare(
    "SELECT id,owner_user_id,name,slug,status,review_note,created_at,updated_at FROM stores WHERE status IN ('submitted','approved','published','changes_requested','rejected','suspended') ORDER BY CASE status WHEN 'submitted' THEN 0 ELSE 1 END,updated_at ASC LIMIT 100"
  ).all();
  return json({ stores: result.results || [] });
}
async function handleStoreReview(request, env, storeId) {
  const auth = await requireStoreReviewer(request, env);
  if (auth.error) return auth.error;
  const valid = validateStoreReview(await readJson(request));
  if (!valid.ok) return json({ error: valid.error }, 400);
  const transitions = {
    approve: { from: ['submitted'], to: 'approved', audit: 'store.review.approve' },
    request_changes: { from: ['submitted'], to: 'changes_requested', audit: 'store.review.request_changes' },
    reject: { from: ['submitted'], to: 'rejected', audit: 'store.review.reject' },
    suspend: { from: ['approved', 'published'], to: 'suspended', audit: 'store.review.suspend' }
  };
  const transition = transitions[valid.action];
  const placeholders = transition.from.map(() => '?').join(',');
  const now = new Date().toISOString();
  const updated = await env.DB.prepare(
    `UPDATE stores SET status=?,review_note=?,updated_at=? WHERE id=? AND status IN (${placeholders}) RETURNING id,owner_user_id,name,slug,status,review_note,created_at,updated_at`
  ).bind(transition.to, valid.note || null, now, storeId, ...transition.from).first();
  if (!updated) return json({ error: 'store_not_found_or_invalid_transition' }, 409);
  await env.DB.prepare(
    'INSERT INTO audit_events(id,actor_user_id,action,resource_type,resource_id,outcome,metadata_json) VALUES(?,?,?,?,?,?,?)'
  ).bind(crypto.randomUUID(), auth.row.id, transition.audit, 'store', storeId, 'success', JSON.stringify({ from: transition.from, to: transition.to, note: valid.note || null })).run();
  return json({ store: updated });
}
function profile(row) {
  return { id: row.id, email: row.email, displayName: row.display_name, businessName: row.business_name, businessType: row.business_type, role: row.role, csrfToken: row.csrf_token };
}
async function handleDisabledRegister(request, env) {
  if (!originAllowed(request, env)) return json({ error: 'origin_not_allowed' }, 403);
  // Fail closed: public signup stays disabled until email verification is implemented and tested.
  return json({ error: 'registration_disabled_until_email_verification' }, 503);
}
// These flows are deliberately restricted to explicitly enabled preview environments.
function previewAuthFlowsEnabled(env) { return env.APP_ENV === 'preview' && env.AUTH_FLOWS_ENABLED === 'true'; }
function emailProviderReady(env) {
  return typeof env.RESEND_API_KEY === 'string' && env.RESEND_API_KEY.startsWith('re_')
    && typeof env.MAIL_FROM === 'string' && EMAIL_RE.test(env.MAIL_FROM)
    && typeof env.APP_ORIGIN === 'string';
}
function escapeHtml(value) {
  return String(value).replaceAll('&', '&amp;').replaceAll('<', '&lt;').replaceAll('>', '&gt;').replaceAll('"', '&quot;').replaceAll("'", '&#39;');
}
async function sendAuthEmail(env, { to, purpose, token, tokenId }) {
  if (!emailProviderReady(env)) return { ok: false, reason: 'provider_not_configured' };
  const verify = purpose === 'email_verification';
  const actionPath = verify ? '/verify-email' : '/reset-password';
  const actionUrl = new URL('/', env.APP_ORIGIN);
  actionUrl.hash = `#${actionPath}/${token}`;
  const subject = verify ? 'Verify your QABS email' : 'Reset your QABS password';
  const text = verify
    ? `Verify your QABS email by opening this link: ${actionUrl.toString()}\nThis link expires in 30 minutes. If you did not request this, ignore this message.`
    : `Reset your QABS password by opening this link: ${actionUrl.toString()}\nThis link expires in 30 minutes. If you did not request this, ignore this message.`;
  const label = verify ? 'Verify email address' : 'Reset password';
  const html = `<!doctype html><html><body><main style="font-family:Arial,sans-serif;max-width:560px;margin:32px auto;padding:24px;color:#14233b"><h1 style="color:#b38b35">QABS</h1><p>${verify ? 'Confirm your email address to activate your QABS account.' : 'A password reset was requested for your QABS account.'}</p><p><a href="${escapeHtml(actionUrl.toString())}" style="display:inline-block;padding:12px 20px;background:#14233b;color:#fff;text-decoration:none;border-radius:6px">${label}</a></p><p>This link expires in 30 minutes and can be used once.</p><p>If you did not request this, you can ignore this email.</p></main></body></html>`;
  try {
    const response = await fetch('https://api.resend.com/emails', {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${env.RESEND_API_KEY}`,
        'Content-Type': 'application/json',
        'Idempotency-Key': `qabs-auth-${purpose}-${tokenId}`
      },
      body: JSON.stringify({ from: env.MAIL_FROM, to: [to], subject, html, text })
    });
    if (!response.ok) return { ok: false, reason: 'provider_rejected', status: response.status };
    const result = await response.json().catch(() => ({}));
    return { ok: Boolean(result.id), emailId: result.id || null };
  } catch {
    return { ok: false, reason: 'provider_unreachable' };
  }
}
async function createActionToken(db, userId, purpose) {
  const token = randomHexToken(32);
  const tokenId = crypto.randomUUID();
  const expiresAt = new Date(Date.now() + 30 * 60 * 1000).toISOString();
  const tokenHash = await sha256(token);
  await db.prepare(`UPDATE auth_action_tokens SET invalidated_at=? WHERE user_id=? AND purpose=? AND consumed_at IS NULL AND invalidated_at IS NULL`)
    .bind(new Date().toISOString(), userId, purpose).run();
  await db.prepare(`INSERT INTO auth_action_tokens(id,user_id,purpose,token_hash,expires_at) VALUES(?,?,?,?,?)`)
    .bind(tokenId, userId, purpose, tokenHash, expiresAt).run();
  return { token, tokenId, tokenHash, expiresAt };
}
async function handleRegister(request, env) {
  if (!originAllowed(request, env)) return json({ error: 'origin_not_allowed' }, 403);
  if (!env.DB) return json({ error: 'auth_database_unavailable' }, 503);
  if (!emailProviderReady(env)) return json({ error: 'email_delivery_not_configured' }, 503);
  const data = await readJson(request);
  const valid = validateRegistration(data);
  if (!valid.ok) return json({ error: valid.error }, 400);
  const ip = request.headers.get('CF-Connecting-IP') || 'unknown';
  // Avoid blocking unrelated people behind the same mobile/carrier NAT address.
  // Keep a broad per-IP ceiling and a stricter per-email ceiling to deter abuse.
  const ipAllowed = await rateLimit(env.DB, `register-ip:${ip}`, 30, 900);
  const emailAllowed = await rateLimit(env.DB, `register-email:${valid.email}`, 5, 900);
  if (!ipAllowed || !emailAllowed) return json({ error: 'too_many_attempts' }, 429);
  const existing = await env.DB.prepare('SELECT id,status FROM users WHERE email=? COLLATE NOCASE').bind(valid.email).first();
  if (existing?.status === 'active') return json({ ok: true, verificationRequired: true, message: 'If registration can proceed, a verification email will be sent.' }, 202);
  let userId = existing?.id;
  if (!userId) {
    userId = crypto.randomUUID();
    const passwordHash = await hashPassword(valid.password);
    try {
      await env.DB.batch([
        env.DB.prepare("INSERT INTO users(id,email,password_hash,display_name,business_name,business_type,status) VALUES(?,?,?,?,?,'individual','pending')")
          .bind(userId, valid.email, passwordHash, valid.displayName, valid.businessName),
        env.DB.prepare("INSERT INTO user_roles(user_id,role_id) VALUES(?,'role_customer')").bind(userId)
      ]);
    } catch {
      // A concurrent registration may have won the unique-email race. Do not disclose account existence.
      return json({ ok: true, verificationRequired: true, message: 'If registration can proceed, a verification email will be sent.' }, 202);
    }
  } else if (existing.status !== 'pending') {
    return json({ ok: true, verificationRequired: true, message: 'If registration can proceed, a verification email will be sent.' }, 202);
  }
  const action = await createActionToken(env.DB, userId, 'email_verification');
  const delivery = await sendAuthEmail(env, { to: valid.email, purpose: 'email_verification', token: action.token, tokenId: action.tokenId });
  if (!delivery.ok) {
    await env.DB.prepare('UPDATE auth_action_tokens SET invalidated_at=? WHERE id=? AND consumed_at IS NULL')
      .bind(new Date().toISOString(), action.tokenId).run();
    console.error('auth_registration_email_delivery_failed');
    return json({ ok: true, verificationRequired: true, message: 'If registration can proceed, a verification email will be sent.' }, 202);
  }
  await env.DB.prepare("INSERT INTO audit_events(id,actor_user_id,action,resource_type,resource_id,outcome) VALUES(?,?,'auth.registration_verification_sent','user',?,'success')")
    .bind(crypto.randomUUID(), userId, userId).run();
  return json({ ok: true, verificationRequired: true, message: 'If registration can proceed, a verification email will be sent.' }, 202);
}
async function handleVerifyEmail(request, env) {
  if (!originAllowed(request, env)) return json({ error: 'origin_not_allowed' }, 403);
  if (!env.DB) return json({ error: 'auth_database_unavailable' }, 503);
  const ip = request.headers.get('CF-Connecting-IP') || 'unknown';
  if (!await rateLimit(env.DB, `verify-email:${ip}`, 10, 900)) return json({ error: 'too_many_attempts' }, 429);
  const data = await readJson(request, 2048);
  const token = typeof data?.token === 'string' ? data.token : '';
  if (!/^[a-f0-9]{64}$/i.test(token)) return json({ error: 'invalid_or_expired_token' }, 400);
  // Verification must not activate an account unless the mailbox owner can receive
  // the separate password-setup link. Otherwise the pending account stays locked.
  if (!emailProviderReady(env)) return json({ error: 'email_delivery_not_configured' }, 503);
  const now = new Date().toISOString();
  const tokenHash = await sha256(token);
  // Discard the password chosen before mailbox ownership was proven. A random,
  // undisclosed credential keeps the account non-loginable until the mailbox owner
  // completes the one-time password-reset/setup flow.
  const lockedPasswordHash = await hashPassword(randomToken(48));
  const result = await env.DB.batch([
    env.DB.prepare("UPDATE users SET password_hash=?,status='active',email_verified_at=?,updated_at=? WHERE id=(SELECT user_id FROM auth_action_tokens WHERE token_hash=? AND purpose='email_verification' AND consumed_at IS NULL AND invalidated_at IS NULL AND expires_at>?) AND status='pending' RETURNING id,email")
      .bind(lockedPasswordHash, now, now, tokenHash, now),
    env.DB.prepare("UPDATE auth_action_tokens SET consumed_at=? WHERE token_hash=? AND purpose='email_verification' AND consumed_at IS NULL AND invalidated_at IS NULL AND expires_at>?")
      .bind(now, tokenHash, now),
  ]);
  if (!result?.[0]?.results?.length) return json({ error: 'invalid_or_expired_token' }, 400);
  const user = result[0].results[0];
  const setupAction = await createActionToken(env.DB, user.id, 'password_reset');
  const delivery = await sendAuthEmail(env, {
    to: user.email,
    purpose: 'password_reset',
    token: setupAction.token,
    tokenId: setupAction.tokenId
  });
  if (!delivery.ok) {
    await env.DB.prepare('UPDATE auth_action_tokens SET invalidated_at=? WHERE id=? AND consumed_at IS NULL')
      .bind(new Date().toISOString(), setupAction.tokenId).run();
    await env.DB.prepare("INSERT INTO audit_events(id,actor_user_id,action,resource_type,resource_id,outcome) VALUES(?,?,'auth.email_verified_password_setup_delivery_failed','user',?,'failure')")
      .bind(crypto.randomUUID(), user.id, user.id).run();
    // Verification succeeded, but the account remains inaccessible. The user can
    // request another password-reset link after mail delivery is restored.
    return json({ ok: true, passwordSetupEmailSent: false, message: 'email_verified_password_setup_unavailable' }, 202);
  }
  await env.DB.prepare("INSERT INTO audit_events(id,actor_user_id,action,resource_type,resource_id,outcome) VALUES(?,?,'auth.email_verified_password_setup_sent','user',?,'success')")
    .bind(crypto.randomUUID(), user.id, user.id).run();
  return json({ ok: true, passwordSetupEmailSent: true, message: 'email_verified_password_setup_sent' });
}
async function handleForgotPassword(request, env) {
  if (!originAllowed(request, env)) return json({ error: 'origin_not_allowed' }, 403);
  if (!env.DB) return json({ error: 'auth_database_unavailable' }, 503);
  if (!emailProviderReady(env)) return json({ error: 'email_delivery_not_configured' }, 503);
  const data = await readJson(request, 2048);
  const email = normalizeEmail(data?.email);
  if (!email) return json({ error: 'invalid_email' }, 400);
  const ip = request.headers.get('CF-Connecting-IP') || 'unknown';
  const allowed = await rateLimit(env.DB, `password-reset:${email}:${ip}`, 3, 900);
  if (!allowed) return json({ error: 'too_many_attempts' }, 429);
  const user = await env.DB.prepare("SELECT id,email FROM users WHERE email=? COLLATE NOCASE AND status='active' AND email_verified_at IS NOT NULL").bind(email).first();
  if (user) {
    const action = await createActionToken(env.DB, user.id, 'password_reset');
    const delivery = await sendAuthEmail(env, { to: user.email, purpose: 'password_reset', token: action.token, tokenId: action.tokenId });
    if (!delivery.ok) {
      await env.DB.prepare('UPDATE auth_action_tokens SET invalidated_at=? WHERE id=? AND consumed_at IS NULL')
        .bind(new Date().toISOString(), action.tokenId).run();
      console.error('auth_password_reset_email_delivery_failed');
      return json({ ok: true, accepted: true, message: 'If the account exists, a password reset email will be sent.' }, 202);
    }
    await env.DB.prepare("INSERT INTO audit_events(id,actor_user_id,action,resource_type,resource_id,outcome) VALUES(?,?,'auth.password_reset_requested','user',?,'success')")
      .bind(crypto.randomUUID(), user.id, user.id).run();
  }
  return json({ ok: true, accepted: true, message: 'If the account exists, a password reset email will be sent.' }, 202);
}
async function handleResetPassword(request, env) {
  if (!originAllowed(request, env)) return json({ error: 'origin_not_allowed' }, 403);
  if (!env.DB) return json({ error: 'auth_database_unavailable' }, 503);
  const data = await readJson(request, 4096);
  const token = typeof data?.token === 'string' ? data.token : '';
  const password = typeof data?.password === 'string' ? data.password : '';
  if (!/^[a-f0-9]{64}$/i.test(token) || password.length < 12 || password.length > 128) {
    return json({ error: 'invalid_or_expired_token_or_password' }, 400);
  }
  const ip = request.headers.get('CF-Connecting-IP') || 'unknown';
  if (!await rateLimit(env.DB, `password-reset-complete:${ip}`, 5, 900)) return json({ error: 'too_many_attempts' }, 429);
  const tokenHash = await sha256(token);
  const now = new Date().toISOString();
  const passwordHash = await hashPassword(password);
  const result = await env.DB.batch([
    env.DB.prepare("UPDATE users SET password_hash=?,updated_at=? WHERE id=(SELECT user_id FROM auth_action_tokens WHERE token_hash=? AND purpose='password_reset' AND consumed_at IS NULL AND invalidated_at IS NULL AND expires_at>?) AND status='active' AND email_verified_at IS NOT NULL RETURNING id")
      .bind(passwordHash, now, tokenHash, now),
    env.DB.prepare("UPDATE sessions SET revoked_at=? WHERE user_id=(SELECT user_id FROM auth_action_tokens WHERE token_hash=? AND purpose='password_reset' AND consumed_at IS NULL AND invalidated_at IS NULL AND expires_at>?) AND revoked_at IS NULL")
      .bind(now, tokenHash, now),
    env.DB.prepare("INSERT INTO audit_events(id,actor_user_id,action,resource_type,resource_id,outcome) SELECT ?,id,'auth.password_reset_completed','user',id,'success' FROM users WHERE id=(SELECT user_id FROM auth_action_tokens WHERE token_hash=? AND purpose='password_reset' AND consumed_at IS NULL AND invalidated_at IS NULL AND expires_at>?)")
      .bind(crypto.randomUUID(), tokenHash, now),
    env.DB.prepare("UPDATE auth_action_tokens SET consumed_at=? WHERE token_hash=? AND purpose='password_reset' AND consumed_at IS NULL AND invalidated_at IS NULL AND expires_at>?")
      .bind(now, tokenHash, now)
  ]);
  if (!result?.[0]?.results?.length) return json({ error: 'invalid_or_expired_token_or_password' }, 400);
  return json({ ok: true, passwordChanged: true, message: 'password_reset_complete' });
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
  const user = await env.DB.prepare("SELECT id,password_hash,status,email_verified_at FROM users WHERE email=? COLLATE NOCASE").bind(email).first();
  if (!user || user.status !== 'active' || !user.email_verified_at || !await verifyPassword(password, user.password_hash)) return json({ error: 'invalid_credentials' }, 401);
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

    if (request.method === 'GET' && path === '/admin/store-reviews') return handleStoreReviewQueue(request, env);
    const storeReviewMatch = path.match(/^\/admin\/store-drafts\/([A-Za-z0-9-]+)\/review$/);
    if (storeReviewMatch && request.method === 'POST') return handleStoreReview(request, env, storeReviewMatch[1]);
    if (request.method === 'GET' && path === '/store-drafts') return handleListStoreDrafts(request, env);
    if (request.method === 'POST' && path === '/store-drafts') return handleCreateStoreDraft(request, env);
    const storeDraftMatch = path.match(/^\/store-drafts\/([A-Za-z0-9-]+)$/);
    if (storeDraftMatch && request.method === 'PATCH') return handleUpdateStoreDraft(request, env, storeDraftMatch[1]);
    const submitStoreMatch = path.match(/^\/store-drafts\/([A-Za-z0-9-]+)\/submit$/);
    if (submitStoreMatch && request.method === 'POST') return handleSubmitStoreDraft(request, env, submitStoreMatch[1]);
    if (request.method === 'POST' && path === '/auth/register') return previewAuthFlowsEnabled(env) ? handleRegister(request, env) : handleDisabledRegister(request, env);
    if (request.method === 'POST' && path === '/auth/verify-email') return previewAuthFlowsEnabled(env) ? handleVerifyEmail(request, env) : json({ error: 'email_verification_not_configured' }, 503);
    if (request.method === 'POST' && path === '/auth/login') return handleLogin(request, env);
    if (request.method === 'GET' && (path === '/me' || path === '/auth/me')) return handleMe(request, env);
    if (request.method === 'POST' && path === '/auth/logout') return handleLogout(request, env);
    if (request.method === 'POST' && path === '/auth/password/forgot') return previewAuthFlowsEnabled(env) ? handleForgotPassword(request, env) : json({ error: 'password_recovery_not_configured' }, 503);
    if (request.method === 'POST' && path === '/auth/password/reset') return previewAuthFlowsEnabled(env) ? handleResetPassword(request, env) : json({ error: 'password_recovery_not_configured' }, 503);
    return json({ error: 'not_found' }, 404);
  }
};
