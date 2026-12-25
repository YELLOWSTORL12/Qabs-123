import { hasLegacyPasswordColumns, rateLimit } from './authSchema.mjs';
const encoder = new TextEncoder();
const PASSWORD_ITERATIONS = 100000;
const TOKEN_RE = /^[a-f0-9]{64}$/;
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
function id() { return crypto.randomUUID(); }
function now() { return new Date().toISOString(); }
function base64url(bytes) { let binary = ''; for (const byte of bytes) binary += String.fromCharCode(byte); return btoa(binary).replaceAll('+', '-').replaceAll('/', '_').replaceAll('=', ''); }
async function sha256(value) { return base64url(new Uint8Array(await crypto.subtle.digest('SHA-256', encoder.encode(value)))); }
function token() { return Array.from(crypto.getRandomValues(new Uint8Array(32)), byte => byte.toString(16).padStart(2, '0')).join(''); }
async function hashPassword(password) {
  const salt = crypto.getRandomValues(new Uint8Array(16));
  const key = await crypto.subtle.importKey('raw', encoder.encode(password), 'PBKDF2', false, ['deriveBits']);
  const bits = await crypto.subtle.deriveBits({ name: 'PBKDF2', hash: 'SHA-256', salt, iterations: PASSWORD_ITERATIONS }, key, 256);
  return `pbkdf2-sha256$${PASSWORD_ITERATIONS}$${base64url(salt)}$${base64url(new Uint8Array(bits))}`;
}
function validEmail(value) { const email = typeof value === 'string' ? value.trim().toLowerCase() : ''; return EMAIL_RE.test(email) && email.length <= 254 ? email : ''; }
function originAllowed(request, env) { const origin = request.headers.get('Origin'); if (!origin) return false; try { return new URL(origin).origin === new URL(env.APP_ORIGIN || request.url).origin; } catch { return false; } }
function cookieName(env) { const name = env.SESSION_COOKIE_NAME || 'qabs_preview_session'; return /^[A-Za-z0-9_-]{1,64}$/.test(name) ? name : 'qabs_preview_session'; }
function sessionCookie(tokenValue, env) { return `${cookieName(env)}=${tokenValue}; Path=/; Max-Age=604800; Secure; HttpOnly; SameSite=Lax`; }
async function createSession(db, userId, env) {
  const raw = base64url(crypto.getRandomValues(new Uint8Array(32))), csrf = base64url(crypto.getRandomValues(new Uint8Array(24))), timestamp = now();
  await db.prepare('INSERT INTO sessions(id,user_id,token_hash,csrf_token,expires_at,created_at,last_seen_at) VALUES(?,?,?,?,?,?,?)').bind(id(), userId, await sha256(raw), csrf, new Date(Date.now() + 7 * 86400000).toISOString(), timestamp, timestamp).run();
  return { raw, csrf };
}
async function sendEmail(env, to, verificationToken, request) {
  const apiKey = typeof env.RESEND_API_KEY === 'string' ? env.RESEND_API_KEY.trim() : '';
  if (!apiKey) return { configured: false, ok: false, providerMessageId: null };
  const endpoint = typeof env.EMAIL_API_URL === 'string' && /^https:\/\//.test(env.EMAIL_API_URL) ? env.EMAIL_API_URL : 'https://api.resend.com/emails';
  const from = typeof (env.EMAIL_FROM || env.MAIL_FROM) === 'string' && (env.EMAIL_FROM || env.MAIL_FROM).trim() ? (env.EMAIL_FROM || env.MAIL_FROM).trim() : 'QABS <no-reply@qabs1.store>';
  const verifyUrl = `${env.APP_ORIGIN || new URL(request.url).origin}/#/verify-email/${verificationToken}`;
  try {
    const response = await fetch(endpoint, { method: 'POST', headers: { Authorization: `Bearer ${apiKey}`, 'Content-Type': 'application/json' }, body: JSON.stringify({ from, to: [to], subject: 'تأكيد بريدك في قبس', text: `رابط تأكيد البريد: ${verifyUrl}`, html: `<p><a href="${verifyUrl}">تأكيد البريد الإلكتروني</a></p>` }) });
    const payload = await response.json().catch(() => ({}));
    return { configured: true, ok: response.ok, providerMessageId: typeof payload?.id === 'string' ? payload.id : null };
  } catch { return { configured: true, ok: false, providerMessageId: null }; }
}
function registrationInput(data) {
  const email = validEmail(data?.email), displayName = typeof data?.displayName === 'string' ? data.displayName.trim() : '';
  const businessName = data?.businessName == null ? null : typeof data.businessName === 'string' ? data.businessName.trim() : undefined;
  const password = typeof data?.password === 'string' ? data.password : '';
  if (!email || displayName.length < 2 || displayName.length > 100 || password.length < 12 || password.length > 128 || businessName === undefined || (businessName !== null && businessName.length > 120)) return null;
  if (data?.businessType !== undefined && data.businessType !== 'individual') return null;
  return { email, displayName, businessName, password };
}
async function issueVerification(db, userId) {
  const value = token(), timestamp = now(), expires = new Date(Date.now() + 24 * 3600000).toISOString();
  await db.batch([
    db.prepare("UPDATE auth_action_tokens SET invalidated_at=? WHERE user_id=? AND purpose='email_verification' AND consumed_at IS NULL AND invalidated_at IS NULL").bind(timestamp, userId),
    db.prepare("INSERT INTO auth_action_tokens(id,user_id,purpose,token_hash,expires_at) VALUES(?,?, 'email_verification',?,?)").bind(id(), userId, await sha256(value), expires)
  ]);
  return value;
}
export function createEmailVerificationHandler({ json, readJson }) {
  return async function handle(request, env, path) {
    if (!['/auth/register', '/auth/email/verify', '/auth/email/resend'].includes(path)) return null;
    if (!originAllowed(request, env)) return json({ error: 'origin_not_allowed' }, 403);
    if (!env.DB) return json({ error: 'auth_database_unavailable' }, 503);
    const previewMode = env.APP_ENV === 'preview' && env.PREVIEW_EMAIL_VERIFICATION_BYPASS === 'true';
    const emailConfigured = typeof env.RESEND_API_KEY === 'string' && env.RESEND_API_KEY.trim().length > 0;
    if (!previewMode && !emailConfigured) return json({ error: 'email_verification_not_configured' }, 503);
    if (path === '/auth/register' && request.method === 'POST') {
      const input = registrationInput(await readJson(request));
      if (!input) return json({ error: 'invalid_registration_input' }, 400);
      const ip = request.headers.get('CF-Connecting-IP') || 'unknown';
      if (!await rateLimit(env.DB, 'register-ip:' + ip, 5, 3600) || !await rateLimit(env.DB, 'register-email:' + input.email, 3, 3600)) return json({ error: 'too_many_attempts' }, 429);
      const existing = await env.DB.prepare('SELECT id FROM users WHERE email=? COLLATE NOCASE').bind(input.email).first();
      if (existing) return json({ error: 'registration_unavailable' }, 409);
      const userId = id(), timestamp = now(), passwordHash = await hashPassword(input.password);
      try {
        const legacyPasswordColumns = await hasLegacyPasswordColumns(env.DB);
        const common = [input.displayName, input.businessName, 'individual', previewMode ? 'active' : 'pending', previewMode ? timestamp : null, timestamp, timestamp];
        const userInsert = legacyPasswordColumns
          ? env.DB.prepare("INSERT INTO users(id,email,password_hash,salt,iterations,display_name,business_name,business_type,status,email_verified_at,created_at,updated_at) VALUES(?,?,?,?,?,?,?,?,?,?,?,?)").bind(userId, input.email, passwordHash, '', PASSWORD_ITERATIONS, ...common)
          : env.DB.prepare("INSERT INTO users(id,email,password_hash,display_name,business_name,business_type,status,email_verified_at,created_at,updated_at) VALUES(?,?,?,?,?,?,?,?,?,?)").bind(userId, input.email, passwordHash, ...common);
        await env.DB.batch([
          userInsert,
          env.DB.prepare("INSERT INTO user_roles(user_id,role_id) VALUES(?, 'role_customer')").bind(userId),
          env.DB.prepare("INSERT INTO audit_events(id,actor_user_id,action,resource_type,resource_id,outcome,metadata_json) VALUES(?,?,'auth.register','user',?,'success',?)").bind(id(), userId, userId, JSON.stringify({ emailVerificationBypassed: previewMode }))
        ]);
      } catch (error) { if (/unique|constraint/i.test(String(error?.message || error))) return json({ error: 'registration_unavailable' }, 409); throw error; }
      if (previewMode) {
        const session = await createSession(env.DB, userId, env);
        return json({ ok: true, emailVerificationBypassed: true }, 201, { 'Set-Cookie': sessionCookie(session.raw, env) });
      }
      const verificationToken = await issueVerification(env.DB, userId);
      const delivery = await sendEmail(env, input.email, verificationToken, request);
      await env.DB.prepare("INSERT INTO email_messages(id,user_id,template_key,recipient_email,provider_message_id,status,attempts,last_error,sent_at) VALUES(?,?, 'email_verification',?,?,? ,1,?,?)").bind(id(), userId, input.email, delivery.providerMessageId, delivery.ok ? 'sent' : 'failed', delivery.ok ? null : 'email_delivery_failed', delivery.ok ? timestamp : null).run();
      if (!delivery.ok) return json({ error: 'email_delivery_failed' }, 502);
      return json({ ok: true, emailVerificationRequired: true }, 201);
    }
    if (path === '/auth/email/resend' && request.method === 'POST') {
      const email = validEmail((await readJson(request))?.email); if (!email) return json({ error: 'invalid_email' }, 400);
      const ip = request.headers.get('CF-Connecting-IP') || 'unknown';
      if (!await rateLimit(env.DB, 'email-resend-ip:' + ip, 10, 3600) || !await rateLimit(env.DB, 'email-resend-email:' + email, 3, 3600)) return json({ error: 'too_many_attempts' }, 429);
      const user = await env.DB.prepare("SELECT id,status FROM users WHERE email=? COLLATE NOCASE").bind(email).first();
      if (!user || user.status !== 'pending') return json({ accepted: true });
      const verificationToken = await issueVerification(env.DB, user.id), delivery = await sendEmail(env, email, verificationToken, request);
      await env.DB.prepare("INSERT INTO email_messages(id,user_id,template_key,recipient_email,provider_message_id,status,attempts,last_error,sent_at) VALUES(?,?, 'email_verification',?,?,? ,1,?,?)").bind(id(), user.id, email, delivery.providerMessageId, delivery.ok ? 'sent' : 'failed', delivery.ok ? null : 'email_delivery_failed', delivery.ok ? now() : null).run();
      return delivery.ok ? json({ accepted: true }) : json({ error: 'email_delivery_failed' }, 502);
    }
    if (path === '/auth/email/verify' && ['GET', 'POST'].includes(request.method)) {
      const data = request.method === 'POST' ? await readJson(request) : Object.fromEntries(new URL(request.url).searchParams);
      const verificationToken = typeof data?.token === 'string' ? data.token.trim().toLowerCase() : '';
      if (!TOKEN_RE.test(verificationToken)) return json({ error: 'invalid_verification_token' }, 400);
      const row = await env.DB.prepare("SELECT id,user_id FROM auth_action_tokens WHERE purpose='email_verification' AND token_hash=? AND consumed_at IS NULL AND invalidated_at IS NULL AND expires_at>? ").bind(await sha256(verificationToken), now()).first();
      if (!row) return json({ error: 'invalid_verification_token' }, 400);
      const consumed = await env.DB.prepare('UPDATE auth_action_tokens SET consumed_at=? WHERE id=? AND consumed_at IS NULL AND invalidated_at IS NULL RETURNING user_id').bind(now(), row.id).first();
      if (!consumed) return json({ error: 'invalid_verification_token' }, 400);
      const timestamp = now();
      await env.DB.batch([
        env.DB.prepare("UPDATE users SET status='active',email_verified_at=?,updated_at=? WHERE id=? AND status='pending'").bind(timestamp, timestamp, row.user_id),
        env.DB.prepare("INSERT INTO audit_events(id,actor_user_id,action,resource_type,resource_id,outcome) VALUES(?,?,'auth.email.verify','user',?,'success')").bind(id(), row.user_id, row.user_id)
      ]);
      return json({ verified: true });
    }
    return json({ error: 'method_not_allowed' }, 405, { Allow: 'GET, POST' });
  };
}
