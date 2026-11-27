var __defProp = Object.defineProperty;
var __name = (target, value) => __defProp(target, "name", { value, configurable: true });

// src/index.ts
var COOKIE = "__Host-qabs_session";
var TTL = 604800;
var ITERATIONS = 1e5;
var enc = new TextEncoder();
function reply(status, body2, headers) {
  const h = new Headers(headers);
  h.set("content-type", "application/json; charset=utf-8");
  h.set("cache-control", "no-store");
  h.set("x-content-type-options", "nosniff");
  h.set("x-frame-options", "DENY");
  h.set("referrer-policy", "no-referrer");
  return new Response(JSON.stringify(body2), { status, headers: h });
}
__name(reply, "reply");
var error = /* @__PURE__ */ __name((status, code) => reply(status, { error: code }), "error");
function b64(bytes) {
  let s = "";
  for (const b of bytes) s += String.fromCharCode(b);
  return btoa(s).replace(/=/g, "").replace(/\+/g, "-").replace(/\//g, "_");
}
__name(b64, "b64");
function unb64(s) {
  const v = s.replace(/-/g, "+").replace(/_/g, "/");
  return Uint8Array.from(atob(v + "=".repeat((4 - v.length % 4) % 4)), (c) => c.charCodeAt(0));
}
__name(unb64, "unb64");
async function digest(s) {
  return b64(new Uint8Array(await crypto.subtle.digest("SHA-256", enc.encode(s))));
}
__name(digest, "digest");
async function hashPassword(password) {
  const salt = crypto.getRandomValues(new Uint8Array(16));
  const key = await crypto.subtle.importKey("raw", enc.encode(password), "PBKDF2", false, ["deriveBits"]);
  const bits = await crypto.subtle.deriveBits({ name: "PBKDF2", hash: "SHA-256", salt, iterations: ITERATIONS }, key, 256);
  return `pbkdf2-sha256$${ITERATIONS}$${b64(salt)}$${b64(new Uint8Array(bits))}`;
}
__name(hashPassword, "hashPassword");
async function checkPassword(password, stored) {
  const [scheme, count, salt, expected] = stored.split("$");
  const iterations = Number(count);
  if (scheme !== "pbkdf2-sha256" || !Number.isInteger(iterations) || iterations < 1e5 || iterations > 1e6 || !salt || !expected) return false;
  try {
    const key = await crypto.subtle.importKey("raw", enc.encode(password), "PBKDF2", false, ["deriveBits"]);
    const actual = new Uint8Array(await crypto.subtle.deriveBits({ name: "PBKDF2", hash: "SHA-256", salt: unb64(salt), iterations }, key, 256));
    const target = unb64(expected);
    if (actual.length !== target.length) return false;
    let diff = 0;
    for (let i = 0; i < actual.length; i++) diff |= actual[i] ^ target[i];
    return diff === 0;
  } catch {
    return false;
  }
}
__name(checkPassword, "checkPassword");
function originAllowed(req, env) {
  const origin = req.headers.get("origin");
  if (!origin) return false;
  try {
    return new URL(origin).origin === new URL(env.APP_ORIGIN ?? req.url).origin;
  } catch {
    return false;
  }
}
__name(originAllowed, "originAllowed");
async function body(req) {
  if (!(req.headers.get("content-type") ?? "").toLowerCase().includes("application/json")) return null;
  if (Number(req.headers.get("content-length") ?? 0) > 8192) return null;
  const text = await req.text();
  if (enc.encode(text).byteLength > 8192) return null;
  try {
    const v = JSON.parse(text);
    return v && typeof v === "object" && !Array.isArray(v) ? v : null;
  } catch {
    return null;
  }
}
__name(body, "body");
function emailValue(v) {
  if (typeof v !== "string") return null;
  const s = v.trim().toLowerCase();
  return s.length <= 254 && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(s) ? s : null;
}
__name(emailValue, "emailValue");
function cookie(req) {
  for (const p of (req.headers.get("cookie") ?? "").split(";")) {
    const [k, ...v] = p.trim().split("=");
    if (k === COOKIE) return v.join("=") || null;
  }
  return null;
}
__name(cookie, "cookie");
function cookieHeader(value, age) {
  return `${COOKIE}=${value}; Path=/; Max-Age=${age}; Secure; HttpOnly; SameSite=Lax`;
}
__name(cookieHeader, "cookieHeader");
async function limited(db, scope, email, ip) {
  const key = await digest(`${scope}|${email}|${ip}`);
  const now = Date.now();
  const windowMs = scope === "login" ? 9e5 : 36e5;
  const max = scope === "login" ? 10 : 5;
  const row = await db.prepare(`
    INSERT INTO auth_rate_limits(scope,key_hash,window_started_at,attempt_count) VALUES(?,?,?,1)
    ON CONFLICT(scope,key_hash) DO UPDATE SET
      attempt_count=CASE WHEN window_started_at<=? THEN 1 ELSE attempt_count+1 END,
      window_started_at=CASE WHEN window_started_at<=? THEN excluded.window_started_at ELSE window_started_at END
    RETURNING attempt_count
  `).bind(scope, key, now, now - windowMs, now - windowMs).first();
  return Number(row?.attempt_count ?? max + 1) <= max;
}
__name(limited, "limited");
function escapeHtml(value) {
  return value.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;").replace(/'/g, "&#39;");
}
__name(escapeHtml, "escapeHtml");
async function limitedAction(db, scope, email, ip) {
  const key = await digest(`${scope}|${email}|${ip}`);
  const now = Date.now();
  const windowMs = 60 * 1e3;
  const row = await db.prepare(`
    INSERT INTO auth_action_rate_limits(scope,key_hash,window_started_at,attempt_count) VALUES(?,?,?,1)
    ON CONFLICT(scope,key_hash) DO UPDATE SET
      attempt_count=CASE WHEN window_started_at<=? THEN 1 ELSE attempt_count+1 END,
      window_started_at=CASE WHEN window_started_at<=? THEN excluded.window_started_at ELSE window_started_at END
    RETURNING attempt_count
  `).bind(scope, key, now, now - windowMs, now - windowMs).first();
  return Number(row?.attempt_count ?? 6) <= 5;
}
__name(limitedAction, "limitedAction");
async function ensureVerificationCodes(db) {
  await db.prepare(`CREATE TABLE IF NOT EXISTS auth_verification_codes (
    id TEXT PRIMARY KEY,
    user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    email_normalized TEXT NOT NULL,
    code_hash TEXT NOT NULL UNIQUE,
    expires_at TEXT NOT NULL,
    sent_at TEXT NOT NULL,
    attempts INTEGER NOT NULL DEFAULT 0,
    consumed_at TEXT,
    created_at TEXT NOT NULL DEFAULT (strftime('%Y-%m-%dT%H:%M:%fZ','now'))
  )`).run();
}
__name(ensureVerificationCodes, "ensureVerificationCodes");
function equalText(a, b) {
  if (typeof a !== "string" || typeof b !== "string" || a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}
__name(equalText, "equalText");
async function issueVerificationCode(db, userId, email) {
  await ensureVerificationCodes(db);
  const nowMs = Date.now();
  const latest = await db.prepare(`SELECT sent_at FROM auth_verification_codes
    WHERE user_id=? AND consumed_at IS NULL ORDER BY created_at DESC LIMIT 1`).bind(userId).first();
  if (latest?.sent_at) {
    const elapsed = nowMs - Date.parse(latest.sent_at);
    if (Number.isFinite(elapsed) && elapsed < 60 * 1000) {
      return { ok: false, retryAfter: Math.max(1, Math.ceil((60 * 1000 - elapsed) / 1000)) };
    }
  }
  const code = String(Math.floor(Math.random() * 1e6)).padStart(6, "0");
  const now = new Date(nowMs).toISOString();
  const expires = new Date(nowMs + 10 * 60 * 1000).toISOString();
  const codeHash = await digest(`qabs-verification-v1|${email}|${code}`);
  await db.batch([
    db.prepare("UPDATE auth_verification_codes SET consumed_at=? WHERE user_id=? AND consumed_at IS NULL").bind(now, userId),
    db.prepare("INSERT INTO auth_verification_codes(id,user_id,email_normalized,code_hash,expires_at,sent_at) VALUES(?,?,?,?,?,?)").bind(crypto.randomUUID(), userId, email, codeHash, expires, now)
  ]);
  return { ok: true, code, expiresAt: expires };
}
__name(issueVerificationCode, "issueVerificationCode");
async function issueActionToken(db, userId, purpose, ttlSeconds) {
  const raw = b64(crypto.getRandomValues(new Uint8Array(32)));
  const hash = await digest(raw);
  const now = (/* @__PURE__ */ new Date()).toISOString();
  const expires = new Date(Date.now() + ttlSeconds * 1e3).toISOString();
  await db.batch([
    db.prepare("UPDATE auth_action_tokens SET consumed_at=? WHERE user_id=? AND purpose=? AND consumed_at IS NULL").bind(now, userId, purpose),
    db.prepare("INSERT INTO auth_action_tokens(id,user_id,purpose,token_hash,expires_at) VALUES(?,?,?,?,?)").bind(crypto.randomUUID(), userId, purpose, hash, expires)
  ]);
  return raw;
}
__name(issueActionToken, "issueActionToken");
async function sendAuthEmail(env, to, subject, html) {
  if (!env.RESEND_API_KEY || !env.AUTH_MAIL_FROM) return false;
  try {
    const response = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: {
        "authorization": `Bearer ${env.RESEND_API_KEY}`,
        "content-type": "application/json"
      },
      body: JSON.stringify({ from: env.AUTH_MAIL_FROM, to: [to], subject, html })
    });
    return response.ok;
  } catch {
    return false;
  }
}
__name(sendAuthEmail, "sendAuthEmail");
async function signup(req, env) {
  if (!originAllowed(req, env)) return error(403, "ORIGIN_NOT_ALLOWED");
  if (!env.DB) return error(503, "AUTH_DATABASE_UNAVAILABLE");
  const data = await body(req);
  if (!data) return error(400, "INVALID_JSON");
  const email = emailValue(data.email);
  const name = typeof data.fullName === "string" ? data.fullName.trim() : "";
  const companyName = typeof data.companyName === "string" ? data.companyName.trim().slice(0, 120) : "";
  const password = typeof data.password === "string" ? data.password : "";
  if (!email || name.length < 2 || name.length > 100 || password.length < 12 || password.length > 128) return error(400, "INVALID_SIGNUP_INPUT");
  if (!await limited(env.DB, "signup", email, req.headers.get("cf-connecting-ip") ?? "unknown")) return error(429, "TOO_MANY_ATTEMPTS");
  const passHash = await hashPassword(password);
  if (await env.DB.prepare("SELECT id FROM users WHERE email_normalized=?").bind(email).first()) {
    return reply(202, { account: { status: "pending_verification" }, emailVerification: "delivery_not_configured" });
  }
  const userId = crypto.randomUUID();
  const tenantId = crypto.randomUUID();
  try {
    await env.DB.batch([
      env.DB.prepare("INSERT INTO users(id,email_normalized,full_name,password_hash,status) VALUES(?,?,?,?,'pending')").bind(userId, email, name, passHash),
      env.DB.prepare("INSERT INTO tenants(id,display_name,status) VALUES(?,?,'pending')").bind(tenantId, companyName || name + " workspace"),
      env.DB.prepare("INSERT INTO tenant_memberships(tenant_id,user_id,role,status) VALUES(?,?,'owner','active')").bind(tenantId, userId)
    ]);
  } catch (cause) {
    const message = cause instanceof Error ? cause.message : String(cause);
    if (/UNIQUE constraint failed: users\\.email_normalized/i.test(message)) {
      return reply(202, { account: { status: "pending_verification" }, emailVerification: "delivery_not_configured" });
    }
    throw cause;
  }
  await ensureVerificationCodes(env.DB);
  let delivery = "delivery_not_configured";
  let retryAfter = null;
  if (env.RESEND_API_KEY && env.AUTH_MAIL_FROM && env.APP_ORIGIN) {
    const issued = await issueVerificationCode(env.DB, userId, email);
    if (!issued.ok) {
      delivery = "cooldown";
      retryAfter = issued.retryAfter;
    } else {
      const verifyUrl = new URL("/verify", env.APP_ORIGIN);
      verifyUrl.searchParams.set("email", email);
      const sent = await sendAuthEmail(
        env,
        email,
        "Verify your QABS account",
        `<p>Hello ${escapeHtml(name)},</p><p>Your QABS verification code is:</p><p style="font-size:28px;font-weight:700;letter-spacing:8px">${issued.code}</p><p>This code expires in 10 minutes and can be used once.</p><p><a href="${escapeHtml(verifyUrl.toString())}">Open verification page</a></p>`
      );
      delivery = sent ? "sent" : "delivery_failed";
      if (!sent) await env.DB.prepare("UPDATE auth_verification_codes SET consumed_at=? WHERE user_id=? AND consumed_at IS NULL").bind((/* @__PURE__ */ new Date()).toISOString(), userId).run();
    }
  }
  return reply(202, { account: { status: "pending_verification" }, emailVerification: delivery, retryAfter, expiresInSeconds: 600 });
}
__name(signup, "signup");
async function login(req, env) {
  if (!originAllowed(req, env)) return error(403, "ORIGIN_NOT_ALLOWED");
  if (!env.DB) return error(503, "AUTH_DATABASE_UNAVAILABLE");
  const data = await body(req);
  if (!data) return error(400, "INVALID_JSON");
  const email = emailValue(data.email);
  const password = typeof data.password === "string" ? data.password : "";
  if (!email || !password || password.length > 128) return error(400, "INVALID_LOGIN_INPUT");
  if (!await limited(env.DB, "login", email, req.headers.get("cf-connecting-ip") ?? "unknown")) return error(429, "TOO_MANY_ATTEMPTS");
  const user = await env.DB.prepare(`
    SELECT u.id,u.email_normalized,u.full_name,u.password_hash,u.status,u.email_verified_at,
      COALESCE(
        (SELECT pra.role FROM platform_role_assignments pra WHERE pra.user_id=u.id AND pra.status='active'
          ORDER BY CASE pra.role WHEN 'super_admin' THEN 0 WHEN 'admin' THEN 1 WHEN 'support_agent' THEN 2
            WHEN 'compliance_officer' THEN 3 WHEN 'staff' THEN 4 ELSE 5 END LIMIT 1),
        (SELECT CASE tm.role WHEN 'owner' THEN 'merchant' ELSE tm.role END
          FROM tenant_memberships tm JOIN tenants t ON t.id=tm.tenant_id
          WHERE tm.user_id=u.id AND tm.status='active' AND t.status='active'
          ORDER BY CASE tm.role WHEN 'owner' THEN 0 WHEN 'merchant' THEN 1 ELSE 2 END LIMIT 1),
        'customer'
      ) AS role
    FROM users u WHERE u.email_normalized=?
  `).bind(email).first();
  const passwordMatches = user ? await checkPassword(password, user.password_hash) : await hashPassword(password).then(() => false);
  if (!user || user.status !== "active" || !user.email_verified_at || !passwordMatches) return error(401, "INVALID_CREDENTIALS_OR_UNVERIFIED_ACCOUNT");
  const raw = b64(crypto.getRandomValues(new Uint8Array(32)));
  const tokenHash = await digest(raw);
  const expires = new Date(Date.now() + TTL * 1e3).toISOString();
  await env.DB.prepare("INSERT INTO sessions(id,user_id,token_hash,expires_at) VALUES(?,?,?,?)").bind(crypto.randomUUID(), user.id, tokenHash, expires).run();
  return reply(
    200,
    { user: { id: user.id, email: user.email_normalized, fullName: user.full_name, role: user.role }, session: { expiresAt: expires } },
    { "set-cookie": cookieHeader(raw, TTL) }
  );
}
__name(login, "login");
async function me(req, env) {
  if (!env.DB) return error(503, "AUTH_DATABASE_UNAVAILABLE");
  const raw = cookie(req);
  if (!raw || raw.length < 32) return error(401, "UNAUTHENTICATED");
  const tokenHash = await digest(raw);
  const user = await env.DB.prepare(`
    SELECT u.id,u.email_normalized AS email,u.full_name AS fullName,
      COALESCE(
        (SELECT pra.role FROM platform_role_assignments pra WHERE pra.user_id=u.id AND pra.status='active'
          ORDER BY CASE pra.role WHEN 'super_admin' THEN 0 WHEN 'admin' THEN 1 WHEN 'support_agent' THEN 2
            WHEN 'compliance_officer' THEN 3 WHEN 'staff' THEN 4 ELSE 5 END LIMIT 1),
        (SELECT CASE tm.role WHEN 'owner' THEN 'merchant' ELSE tm.role END
          FROM tenant_memberships tm JOIN tenants t ON t.id=tm.tenant_id
          WHERE tm.user_id=u.id AND tm.status='active' AND t.status='active'
          ORDER BY CASE tm.role WHEN 'owner' THEN 0 WHEN 'merchant' THEN 1 ELSE 2 END LIMIT 1),
        'customer'
      ) AS role
    FROM sessions s JOIN users u ON u.id=s.user_id
    WHERE s.token_hash=? AND s.revoked_at IS NULL
      AND s.expires_at>strftime('%Y-%m-%dT%H:%M:%fZ','now')
      AND u.status='active' AND u.email_verified_at IS NOT NULL
  `).bind(tokenHash).first();
  return user ? reply(200, { user }) : error(401, "UNAUTHENTICATED");
}
__name(me, "me");
async function resendVerification(req, env) {
  if (!originAllowed(req, env)) return error(403, "ORIGIN_NOT_ALLOWED");
  if (!env.DB) return error(503, "AUTH_DATABASE_UNAVAILABLE");
  const data = await body(req);
  const email = emailValue(data?.email);
  if (!email) return error(400, "INVALID_EMAIL");
  const ip = req.headers.get("cf-connecting-ip") ?? "unknown";
  if (!await limitedAction(env.DB, "verification_resend", email, ip)) return error(429, "TOO_MANY_ATTEMPTS");
  await ensureVerificationCodes(env.DB);
  const user = await env.DB.prepare("SELECT id,full_name FROM users WHERE email_normalized=? AND status='pending' AND email_verified_at IS NULL").bind(email).first();
  if (user && env.RESEND_API_KEY && env.AUTH_MAIL_FROM && env.APP_ORIGIN) {
    const issued = await issueVerificationCode(env.DB, user.id, email);
    if (!issued.ok) return reply(429, { error: "VERIFICATION_COOLDOWN", retryAfter: issued.retryAfter }, { "retry-after": String(issued.retryAfter) });
    const verifyUrl = new URL("/verify", env.APP_ORIGIN);
    verifyUrl.searchParams.set("email", email);
    const sent = await sendAuthEmail(
      env,
      email,
      "Verify your QABS account",
      `<p>Hello ${escapeHtml(user.full_name)},</p><p>Your QABS verification code is:</p><p style="font-size:28px;font-weight:700;letter-spacing:8px">${issued.code}</p><p>This code expires in 10 minutes and can be used once.</p><p><a href="${escapeHtml(verifyUrl.toString())}">Open verification page</a></p>`
    );
    if (!sent) await env.DB.prepare("UPDATE auth_verification_codes SET consumed_at=? WHERE user_id=? AND consumed_at IS NULL").bind((/* @__PURE__ */ new Date()).toISOString(), user.id).run();
  }
  return reply(202, { ok: true, message: "If the account can receive a verification email, instructions will be sent." });
}
__name(resendVerification, "resendVerification");
async function requestPasswordReset(req, env) {
  if (!originAllowed(req, env)) return error(403, "ORIGIN_NOT_ALLOWED");
  if (!env.DB) return error(503, "AUTH_DATABASE_UNAVAILABLE");
  const data = await body(req);
  const email = emailValue(data?.email);
  if (!email) return error(400, "INVALID_EMAIL");
  const ip = req.headers.get("cf-connecting-ip") ?? "unknown";
  if (!await limitedAction(env.DB, "password_reset_request", email, ip)) return error(429, "TOO_MANY_ATTEMPTS");
  const user = await env.DB.prepare("SELECT id,full_name FROM users WHERE email_normalized=? AND status='active' AND email_verified_at IS NOT NULL").bind(email).first();
  if (user && env.RESEND_API_KEY && env.AUTH_MAIL_FROM && env.APP_ORIGIN) {
    const token = await issueActionToken(env.DB, user.id, "password_reset", 30 * 60);
    const link = new URL("/reset-password", env.APP_ORIGIN);
    link.searchParams.set("token", token);
    const sent = await sendAuthEmail(
      env,
      email,
      "Reset your QABS password",
      `<p>Hello ${escapeHtml(user.full_name)},</p><p><a href="${escapeHtml(link.toString())}">Reset password</a></p><p>This link expires in 30 minutes. If you did not request this, ignore this email.</p>`
    );
    if (!sent) await env.DB.prepare("UPDATE auth_action_tokens SET consumed_at=? WHERE token_hash=?").bind((/* @__PURE__ */ new Date()).toISOString(), await digest(token)).run();
  }
  return reply(202, { ok: true, message: "If the account exists and can receive email, reset instructions will be sent." });
}
__name(requestPasswordReset, "requestPasswordReset");
async function verifyEmail(req, env) {
  if (!originAllowed(req, env)) return error(403, "ORIGIN_NOT_ALLOWED");
  if (!env.DB) return error(503, "AUTH_DATABASE_UNAVAILABLE");
  const data = await body(req);
  const email = emailValue(data?.email);
  const code = typeof data?.code === "string" ? data.code.trim() : "";
  if (!email || !/^\d{6}$/.test(code)) return error(400, "INVALID_VERIFICATION_CODE");
  await ensureVerificationCodes(env.DB);
  const row = await env.DB.prepare(`SELECT c.id,c.user_id,c.code_hash,c.expires_at,c.attempts
    FROM auth_verification_codes c JOIN users u ON u.id=c.user_id
    WHERE c.email_normalized=? AND c.consumed_at IS NULL ORDER BY c.created_at DESC LIMIT 1`).bind(email).first();
  if (!row) return error(400, "INVALID_OR_EXPIRED_VERIFICATION_CODE");
  if (row.attempts >= 5) return error(429, "VERIFICATION_ATTEMPTS_EXCEEDED");
  if (Date.parse(row.expires_at) <= Date.now()) return error(400, "INVALID_OR_EXPIRED_VERIFICATION_CODE");
  const expected = await digest(`qabs-verification-v1|${email}|${code}`);
  if (!equalText(expected, row.code_hash)) {
    await env.DB.prepare("UPDATE auth_verification_codes SET attempts=attempts+1 WHERE id=? AND consumed_at IS NULL").bind(row.id).run();
    return error(400, "INVALID_VERIFICATION_CODE");
  }
  const now = (/* @__PURE__ */ new Date()).toISOString();
  const results = await env.DB.batch([
    env.DB.prepare("UPDATE users SET status='active', email_verified_at=?, updated_at=? WHERE id=? AND status='pending'").bind(now, now, row.user_id),
    env.DB.prepare("UPDATE tenants SET status='active', updated_at=? WHERE id IN (SELECT tenant_id FROM tenant_memberships WHERE user_id=?) AND status='pending'").bind(now, row.user_id),
    env.DB.prepare("UPDATE auth_verification_codes SET consumed_at=? WHERE id=? AND consumed_at IS NULL").bind(now, row.id)
  ]);
  if (Number(results[0]?.meta?.changes ?? 0) !== 1 || Number(results[2]?.meta?.changes ?? 0) !== 1) return error(400, "INVALID_OR_EXPIRED_VERIFICATION_CODE");
  return reply(200, { ok: true, emailVerified: true });
}
__name(verifyEmail, "verifyEmail");
async function resetPassword(req, env) {
  if (!originAllowed(req, env)) return error(403, "ORIGIN_NOT_ALLOWED");
  if (!env.DB) return error(503, "AUTH_DATABASE_UNAVAILABLE");
  const data = await body(req);
  const token = typeof data?.token === "string" ? data.token : "";
  const password = typeof data?.password === "string" ? data.password : "";
  if (token.length < 32 || token.length > 128 || password.length < 12 || password.length > 128) {
    return error(400, "INVALID_PASSWORD_RESET_INPUT");
  }
  const tokenHash = await digest(token);
  const tokenRecord = await env.DB.prepare(`SELECT user_id FROM auth_action_tokens
    WHERE token_hash=? AND purpose='password_reset' AND consumed_at IS NULL AND expires_at>?`).bind(tokenHash, (/* @__PURE__ */ new Date()).toISOString()).first();
  if (!tokenRecord) return error(400, "INVALID_OR_EXPIRED_RESET_TOKEN");
  const now = (/* @__PURE__ */ new Date()).toISOString();
  const passHash = await hashPassword(password);
  const results = await env.DB.batch([
    env.DB.prepare(`UPDATE users SET password_hash=?, updated_at=? WHERE id=(
      SELECT user_id FROM auth_action_tokens
      WHERE token_hash=? AND purpose='password_reset' AND consumed_at IS NULL AND expires_at>?
    ) AND status='active' AND email_verified_at IS NOT NULL`).bind(passHash, now, tokenHash, now),
    env.DB.prepare(`UPDATE sessions SET revoked_at=? WHERE user_id=(
      SELECT user_id FROM auth_action_tokens
      WHERE token_hash=? AND purpose='password_reset' AND consumed_at IS NULL AND expires_at>?
    ) AND revoked_at IS NULL`).bind(now, tokenHash, now),
    env.DB.prepare(`UPDATE auth_action_tokens SET consumed_at=? WHERE token_hash=?
      AND purpose='password_reset' AND consumed_at IS NULL AND expires_at>?`).bind(now, tokenHash, now)
  ]);
  if (Number(results[0]?.meta?.changes ?? 0) !== 1 || Number(results[2]?.meta?.changes ?? 0) !== 1) {
    return error(400, "INVALID_OR_EXPIRED_RESET_TOKEN");
  }
  return reply(200, { ok: true, passwordChanged: true, sessionsRevoked: true });
}
__name(resetPassword, "resetPassword");
async function logout(req, env) {
  if (!originAllowed(req, env)) return error(403, "ORIGIN_NOT_ALLOWED");
  if (!env.DB) return error(503, "AUTH_DATABASE_UNAVAILABLE");
  const raw = cookie(req);
  if (raw) await env.DB.prepare("UPDATE sessions SET revoked_at=strftime('%Y-%m-%dT%H:%M:%fZ','now') WHERE token_hash=? AND revoked_at IS NULL").bind(await digest(raw)).run();
  return reply(200, { ok: true }, { "set-cookie": cookieHeader("", 0) });
}
__name(logout, "logout");
async function authenticatedUserId(req, env) {
  if (!env.DB) return null;
  const raw = cookie(req);
  if (!raw || raw.length < 32) return null;
  const row = await env.DB.prepare(`
    SELECT u.id AS user_id
    FROM sessions s JOIN users u ON u.id=s.user_id
    WHERE s.token_hash=? AND s.revoked_at IS NULL
      AND s.expires_at>strftime('%Y-%m-%dT%H:%M:%fZ','now')
      AND u.status='active' AND u.email_verified_at IS NOT NULL
    LIMIT 1
  `).bind(await digest(raw)).first();
  return row?.user_id ?? null;
}
__name(authenticatedUserId, "authenticatedUserId");
async function activeTenantForUser(db, userId) {
  const memberships = await db.prepare(`
    SELECT tm.tenant_id
    FROM tenant_memberships tm
    JOIN tenants t ON t.id=tm.tenant_id
    WHERE tm.user_id=? AND tm.status='active' AND t.status='active'
    ORDER BY tm.created_at ASC
    LIMIT 2
  `).bind(userId).all();
  if (memberships.results.length > 1) return { tenantId: null, ambiguous: true };
  return { tenantId: memberships.results[0]?.tenant_id ?? null, ambiguous: false };
}
__name(activeTenantForUser, "activeTenantForUser");
async function serviceRequests(req, env) {
  if (!env.DB) return error(503, "REQUESTS_DATABASE_UNAVAILABLE");
  const userId = await authenticatedUserId(req, env);
  if (!userId) return error(401, "UNAUTHENTICATED");
  const platformAdmin = await env.DB.prepare(`
    SELECT 1 AS allowed FROM platform_role_assignments
    WHERE user_id=? AND status='active' AND role IN ('admin','super_admin')
    LIMIT 1
  `).bind(userId).first();
  const canReadAll = platformAdmin?.allowed === 1;
  if (req.method === "GET") {
    const url = new URL(req.url);
    const limit = Math.min(100, Math.max(1, Number(url.searchParams.get("limit") ?? 50) || 50));
    if (canReadAll) {
      const result2 = await env.DB.prepare(`
        SELECT id,tenant_id,service_code,status,payload_json,created_at,updated_at
        FROM service_requests ORDER BY created_at DESC LIMIT ?
      `).bind(limit).all();
      return reply(200, { requests: result2.results });
    }
    const membership2 = await activeTenantForUser(env.DB, userId);
    if (membership2.ambiguous) return error(409, "ACTIVE_TENANT_SELECTION_REQUIRED");
    if (!membership2.tenantId) return error(403, "ACTIVE_TENANT_REQUIRED");
    const result = await env.DB.prepare(`
      SELECT id,tenant_id,service_code,status,payload_json,created_at,updated_at
      FROM service_requests WHERE tenant_id=? ORDER BY created_at DESC LIMIT ?
    `).bind(membership2.tenantId, limit).all();
    return reply(200, { requests: result.results });
  }
  if (req.method !== "POST") return error(405, "METHOD_NOT_ALLOWED");
  if (!originAllowed(req, env)) return error(403, "ORIGIN_NOT_ALLOWED");
  const data = await body(req);
  if (!data) return error(400, "INVALID_JSON");
  if (Object.keys(data).some((key) => key !== "serviceCode" && key !== "payload" && key !== "attemptId")) {
    return error(400, "UNSUPPORTED_REQUEST_FIELD");
  }
  const serviceCode = typeof data.serviceCode === "string" ? data.serviceCode.trim() : "";
  const attemptId = typeof data.attemptId === "string" ? data.attemptId.trim() : "";
  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(attemptId)) return error(400, "INVALID_ATTEMPT_ID");
  const allowedServices = /* @__PURE__ */ new Set(["formation", "compliance", "store", "payment_setup", "identity", "development", "marketing", "consulting", "digital", "qabs_ai"]);
  if (!allowedServices.has(serviceCode)) return error(400, "INVALID_SERVICE_CODE");
  const payload = data.payload;
  if (!payload || typeof payload !== "object" || Array.isArray(payload)) return error(400, "INVALID_REQUEST_PAYLOAD");
  const payloadJson = JSON.stringify(payload);
  if (enc.encode(payloadJson).byteLength > 6144) return error(413, "REQUEST_PAYLOAD_TOO_LARGE");
  const membership = await activeTenantForUser(env.DB, userId);
  if (membership.ambiguous) return error(409, "ACTIVE_TENANT_SELECTION_REQUIRED");
  if (!membership.tenantId) return error(403, "ACTIVE_TENANT_REQUIRED");
  const id = crypto.randomUUID();
  const inserted = await env.DB.prepare(`
    INSERT OR IGNORE INTO service_requests(id,tenant_id,service_code,status,payload_json,idempotency_key)
    VALUES(?,?,?,'submitted',?,?)
  `).bind(id, membership.tenantId, serviceCode, payloadJson, attemptId).run();
  const created = await env.DB.prepare(`
    SELECT id,tenant_id,service_code,status,payload_json,created_at,updated_at
    FROM service_requests WHERE tenant_id=? AND idempotency_key=? LIMIT 1
  `).bind(membership.tenantId, attemptId).first();
  if (!created) return error(500, "REQUEST_CREATE_FAILED");
  return reply(Number(inserted?.meta?.changes ?? 0) > 0 ? 201 : 200, { request: created });
}
__name(serviceRequests, "serviceRequests");
var index_default = {
  async fetch(req, env) {
    const url = new URL(req.url);
    if (url.pathname === "/healthz" || url.pathname === "/api/v1/health") {
      return req.method === "GET" ? reply(200, { service: "qabs-worker-api", status: "ok", environment: env.APP_ENV ?? "isolated-foundation", version: "0.2.0" }) : error(405, "METHOD_NOT_ALLOWED");
    }
    if (url.pathname === "/api/v1/requests") return serviceRequests(req, env);
    if (url.pathname === "/api/v1/auth/signup") return req.method === "POST" ? signup(req, env) : error(405, "METHOD_NOT_ALLOWED");
    if (url.pathname === "/api/v1/auth/login") return req.method === "POST" ? login(req, env) : error(405, "METHOD_NOT_ALLOWED");
    if (url.pathname === "/api/v1/auth/me") return req.method === "GET" ? me(req, env) : error(405, "METHOD_NOT_ALLOWED");
    if (url.pathname === "/api/v1/auth/logout") return req.method === "POST" ? logout(req, env) : error(405, "METHOD_NOT_ALLOWED");
    if (url.pathname === "/api/v1/auth/verify-email") return req.method === "POST" ? verifyEmail(req, env) : error(405, "METHOD_NOT_ALLOWED");
    if (url.pathname === "/api/v1/auth/verification/resend") return req.method === "POST" ? resendVerification(req, env) : error(405, "METHOD_NOT_ALLOWED");
    if (url.pathname === "/api/v1/auth/password/forgot") return req.method === "POST" ? requestPasswordReset(req, env) : error(405, "METHOD_NOT_ALLOWED");
    if (url.pathname === "/api/v1/auth/password/reset") return req.method === "POST" ? resetPassword(req, env) : error(405, "METHOD_NOT_ALLOWED");
    return error(404, "NOT_FOUND");
  }
};

// src/auth-entry.ts
var AUTH_PATHS = /* @__PURE__ */ new Set([
  "/api/v1/auth/signup",
  "/api/v1/auth/login",
  "/api/v1/auth/me",
  "/api/v1/auth/logout",
  "/api/v1/auth/verify-email",
  "/api/v1/auth/verification/resend",
  "/api/v1/auth/password/forgot",
  "/api/v1/auth/password/reset",
  "/api/v1/requests",
  "/healthz",
  "/api/v1/health"
]);
var auth_entry_default = {
  async fetch(request, env, ctx) {
    const { pathname } = new URL(request.url);
    if (!AUTH_PATHS.has(pathname)) {
      return new Response(JSON.stringify({ error: "NOT_FOUND" }), {
        status: 404,
        headers: { "content-type": "application/json; charset=utf-8" }
      });
    }
    return index_default.fetch(request, env, ctx);
  }
};
export {
  auth_entry_default as default
};
//# sourceMappingURL=auth-entry.js.map
