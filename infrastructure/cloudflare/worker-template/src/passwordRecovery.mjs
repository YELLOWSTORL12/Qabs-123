import { rateLimit } from './authSchema.mjs';
const encoder = new TextEncoder();
const PASSWORD_ITERATIONS = 100000;
const HEX_TOKEN_RE = /^[a-f0-9]{64}$/;
function id() { return crypto.randomUUID(); }
function now() { return new Date().toISOString(); }
function base64url(bytes) { let binary = ''; for (const byte of bytes) binary += String.fromCharCode(byte); return btoa(binary).replaceAll('+', '-').replaceAll('/', '_').replaceAll('=', ''); }
async function sha256(value) { return base64url(new Uint8Array(await crypto.subtle.digest('SHA-256', encoder.encode(value)))); }
function randomHexToken() { return Array.from(crypto.getRandomValues(new Uint8Array(32)), byte => byte.toString(16).padStart(2, '0')).join(''); }
async function hashPassword(password) {
  const salt = crypto.getRandomValues(new Uint8Array(16));
  const key = await crypto.subtle.importKey('raw', encoder.encode(password), 'PBKDF2', false, ['deriveBits']);
  const bits = await crypto.subtle.deriveBits({ name: 'PBKDF2', hash: 'SHA-256', salt, iterations: PASSWORD_ITERATIONS }, key, 256);
  return `pbkdf2-sha256$${PASSWORD_ITERATIONS}$${base64url(salt)}$${base64url(new Uint8Array(bits))}`;
}
function validEmail(value) { const email = typeof value === 'string' ? value.trim().toLowerCase() : ''; return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) && email.length <= 254 ? email : ''; }
function originAllowed(request, env) { const origin = request.headers.get('Origin'); if (!origin) return false; try { return new URL(origin).origin === new URL(env.APP_ORIGIN || request.url).origin; } catch { return false; } }
async function sendEmail(env, to, token, request) {
  const apiKey = typeof env.RESEND_API_KEY === 'string' ? env.RESEND_API_KEY.trim() : '';
  if (!apiKey) return { configured: false, ok: false };
  const endpoint = typeof env.EMAIL_API_URL === 'string' && /^https:\/\//.test(env.EMAIL_API_URL) ? env.EMAIL_API_URL : 'https://api.resend.com/emails';
  const from = typeof (env.EMAIL_FROM || env.MAIL_FROM) === 'string' && (env.EMAIL_FROM || env.MAIL_FROM).trim() ? (env.EMAIL_FROM || env.MAIL_FROM).trim() : 'QABS <no-reply@qabs1.store>';
  const resetUrl = `${env.APP_ORIGIN || new URL(request.url).origin}/#/reset-password/${token}`;
  try {
    const response = await fetch(endpoint, { method: 'POST', headers: { Authorization: `Bearer ${apiKey}`, 'Content-Type': 'application/json' }, body: JSON.stringify({ from, to: [to], subject: 'استعادة كلمة مرور قبس', text: `رابط استعادة كلمة المرور: ${resetUrl}`, html: `<p><a href="${resetUrl}">استعادة كلمة المرور</a></p>` }) });
    const payload = await response.json().catch(() => ({}));
    return { configured: true, ok: response.ok, providerMessageId: typeof payload?.id === 'string' ? payload.id : null };
  } catch { return { configured: true, ok: false }; }
}
async function issueToken(db, userId) {
  const token = randomHexToken(), createdAt = now(), expiresAt = new Date(Date.now() + 30 * 60 * 1000).toISOString();
  await db.batch([
    db.prepare("UPDATE auth_action_tokens SET invalidated_at=? WHERE user_id=? AND purpose='password_reset' AND consumed_at IS NULL AND invalidated_at IS NULL").bind(createdAt, userId),
    db.prepare("INSERT INTO auth_action_tokens(id,user_id,purpose,token_hash,expires_at) VALUES(?,?, 'password_reset',?,?)").bind(id(), userId, await sha256(token), expiresAt)
  ]);
  return token;
}
function validateReset(data) {
  const token = typeof data?.token === 'string' ? data.token.trim().toLowerCase() : '';
  const password = typeof data?.password === 'string' ? data.password : '';
  if (!HEX_TOKEN_RE.test(token) || password.length < 12 || password.length > 128) return null;
  return { token, password };
}
export function createPasswordRecoveryHandler({ json, readJson }) {
  return async function handle(request, env, path) {
    if (!['/auth/password/forgot', '/auth/password/reset'].includes(path)) return null;
    if (!originAllowed(request, env)) return json({ error: 'origin_not_allowed' }, 403);
    const previewMode = env.APP_ENV === 'preview' && env.PREVIEW_EMAIL_VERIFICATION_BYPASS === 'true';
    const emailConfigured = typeof env.RESEND_API_KEY === 'string' && env.RESEND_API_KEY.trim().length > 0;
    if (!previewMode && !emailConfigured) return json({ error: 'password_recovery_not_configured' }, 503);
    if (!env.DB) return json({ error: 'auth_database_unavailable' }, 503);
    if (request.method === 'POST' && path === '/auth/password/forgot') {
      const email = validEmail((await readJson(request))?.email);
      if (!email) return json({ error: 'invalid_email' }, 400);
      const ip = request.headers.get('CF-Connecting-IP') || 'unknown';
      if (!await rateLimit(env.DB, 'password-reset-ip:' + ip, 10, 3600) || !await rateLimit(env.DB, 'password-reset-email:' + email, 5, 900)) return json({ error: 'too_many_attempts' }, 429);
      const user = await env.DB.prepare("SELECT id FROM users WHERE email=? COLLATE NOCASE AND status='active'").bind(email).first();
      if (!user) return json({ accepted: true });
      const token = await issueToken(env.DB, user.id);
      if (!emailConfigured) return json({ accepted: true, previewToken: token });
      const delivery = await sendEmail(env, email, token, request);
      await env.DB.prepare("INSERT INTO email_messages(id,user_id,template_key,recipient_email,provider_message_id,status,attempts,last_error,sent_at) VALUES(?,?, 'password_reset',?,?,? ,1,?,?)").bind(id(), user.id, email, delivery.providerMessageId || null, delivery.ok ? 'sent' : 'failed', delivery.ok ? null : 'email_delivery_failed', delivery.ok ? now() : null).run();
      return delivery.ok ? json({ accepted: true }) : json({ error: 'email_delivery_failed' }, 502);
    }
    if (request.method === 'POST' && path === '/auth/password/reset') {
      const valid = validateReset(await readJson(request));
      if (!valid) return json({ error: 'invalid_reset_input' }, 400);
      const tokenRow = await env.DB.prepare("SELECT id,user_id FROM auth_action_tokens WHERE purpose='password_reset' AND token_hash=? AND consumed_at IS NULL AND invalidated_at IS NULL AND expires_at>? ").bind(await sha256(valid.token), now()).first();
      if (!tokenRow) return json({ error: 'invalid_reset_token' }, 400);
      const consumed = await env.DB.prepare("UPDATE auth_action_tokens SET consumed_at=? WHERE id=? AND consumed_at IS NULL AND invalidated_at IS NULL RETURNING id,user_id").bind(now(), tokenRow.id).first();
      if (!consumed) return json({ error: 'invalid_reset_token' }, 400);
      const timestamp = now();
      await env.DB.batch([
        env.DB.prepare('UPDATE users SET password_hash=?,updated_at=? WHERE id=?').bind(await hashPassword(valid.password), timestamp, tokenRow.user_id),
        env.DB.prepare('UPDATE sessions SET revoked_at=? WHERE user_id=? AND revoked_at IS NULL').bind(timestamp, tokenRow.user_id),
        env.DB.prepare("INSERT INTO audit_events(id,actor_user_id,action,resource_type,resource_id,outcome) VALUES(?,?,'auth.password.reset','user',?,'success')").bind(id(), tokenRow.user_id, tokenRow.user_id)
      ]);
      return json({ passwordChanged: true });
    }
    return json({ error: 'method_not_allowed' }, 405, { Allow: 'POST' });
  };
}
