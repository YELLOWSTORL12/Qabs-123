export interface D1Statement {
  bind(...values: unknown[]): D1Statement;
  first<T = Record<string, unknown>>(): Promise<T | null>;
  all<T = Record<string, unknown>>(): Promise<{ results: T[] }>;
  run(): Promise<unknown>;
}
export interface D1Result {
  success: boolean;
  meta?: { changes?: number };
}
export interface D1Database {
  prepare(sql: string): D1Statement;
  batch(statements: D1Statement[]): Promise<D1Result[]>;
}
export interface Env {
  DB?: D1Database;
  APP_ENV?: string;
  APP_ORIGIN?: string;
  RESEND_API_KEY?: string;
  AUTH_MAIL_FROM?: string;
}

const COOKIE = "__Host-qabs_session";
const TTL = 604800;
// Cloudflare Workers WebCrypto rejects PBKDF2 iteration counts above 100000.
// Keep the encoded count explicit so signup and login use the same supported value.
const ITERATIONS = 100000;
const enc = new TextEncoder();

function reply(status: number, body: Record<string, unknown>, headers?: HeadersInit): Response {
  const h = new Headers(headers);
  h.set("content-type", "application/json; charset=utf-8");
  h.set("cache-control", "no-store");
  h.set("x-content-type-options", "nosniff");
  h.set("x-frame-options", "DENY");
  h.set("referrer-policy", "no-referrer");
  return new Response(JSON.stringify(body), { status, headers: h });
}
const error = (status: number, code: string) => reply(status, { error: code });
function b64(bytes: Uint8Array): string {
  let s = "";
  for (const b of bytes) s += String.fromCharCode(b);
  return btoa(s).replace(/=/g, "").replace(/\+/g, "-").replace(/\//g, "_");
}
function unb64(s: string): Uint8Array {
  const v = s.replace(/-/g, "+").replace(/_/g, "/");
  return Uint8Array.from(atob(v + "=".repeat((4 - v.length % 4) % 4)), c => c.charCodeAt(0));
}
async function digest(s: string): Promise<string> {
  return b64(new Uint8Array(await crypto.subtle.digest("SHA-256", enc.encode(s))));
}
async function hashPassword(password: string): Promise<string> {
  const salt = crypto.getRandomValues(new Uint8Array(16));
  const key = await crypto.subtle.importKey("raw", enc.encode(password), "PBKDF2", false, ["deriveBits"]);
  const bits = await crypto.subtle.deriveBits({ name: "PBKDF2", hash: "SHA-256", salt, iterations: ITERATIONS }, key, 256);
  return `pbkdf2-sha256$${ITERATIONS}$${b64(salt)}$${b64(new Uint8Array(bits))}`;
}
async function checkPassword(password: string, stored: string): Promise<boolean> {
  const [scheme, count, salt, expected] = stored.split("$");
  const iterations = Number(count);
  if (scheme !== "pbkdf2-sha256" || !Number.isInteger(iterations) || iterations < 100000 || iterations > 1000000 || !salt || !expected) return false;
  try {
    const key = await crypto.subtle.importKey("raw", enc.encode(password), "PBKDF2", false, ["deriveBits"]);
    const actual = new Uint8Array(await crypto.subtle.deriveBits({ name: "PBKDF2", hash: "SHA-256", salt: unb64(salt), iterations }, key, 256));
    const target = unb64(expected);
    if (actual.length !== target.length) return false;
    let diff = 0;
    for (let i = 0; i < actual.length; i++) diff |= actual[i] ^ target[i];
    return diff === 0;
  } catch { return false; }
}
function originAllowed(req: Request, env: Env): boolean {
  const origin = req.headers.get("origin");
  if (!origin) return false;
  try { return new URL(origin).origin === new URL(env.APP_ORIGIN ?? req.url).origin; }
  catch { return false; }
}
async function body(req: Request): Promise<Record<string, unknown> | null> {
  if (!(req.headers.get("content-type") ?? "").toLowerCase().includes("application/json")) return null;
  if (Number(req.headers.get("content-length") ?? 0) > 8192) return null;
  const text = await req.text();
  if (enc.encode(text).byteLength > 8192) return null;
  try {
    const v: unknown = JSON.parse(text);
    return v && typeof v === "object" && !Array.isArray(v) ? v as Record<string, unknown> : null;
  } catch { return null; }
}
function emailValue(v: unknown): string | null {
  if (typeof v !== "string") return null;
  const s = v.trim().toLowerCase();
  return s.length <= 254 && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(s) ? s : null;
}
function cookie(req: Request): string | null {
  for (const p of (req.headers.get("cookie") ?? "").split(";")) {
    const [k, ...v] = p.trim().split("=");
    if (k === COOKIE) return v.join("=") || null;
  }
  return null;
}
function cookieHeader(value: string, age: number): string {
  return `${COOKIE}=${value}; Path=/; Max-Age=${age}; Secure; HttpOnly; SameSite=Lax`;
}
async function limited(db: D1Database, scope: "signup" | "login", email: string, ip: string): Promise<boolean> {
  const key = await digest(`${scope}|${email}|${ip}`);
  const now = Date.now();
  const windowMs = scope === "login" ? 900000 : 3600000;
  const max = scope === "login" ? 10 : 5;
  const row = await db.prepare(`
    INSERT INTO auth_rate_limits(scope,key_hash,window_started_at,attempt_count) VALUES(?,?,?,1)
    ON CONFLICT(scope,key_hash) DO UPDATE SET
      attempt_count=CASE WHEN window_started_at<=? THEN 1 ELSE attempt_count+1 END,
      window_started_at=CASE WHEN window_started_at<=? THEN excluded.window_started_at ELSE window_started_at END
    RETURNING attempt_count
  `).bind(scope, key, now, now-windowMs, now-windowMs).first<{attempt_count:number}>();
  return Number(row?.attempt_count ?? max+1) <= max;
}

function escapeHtml(value: string): string {
  return value.replace(/&/g,"&amp;").replace(/</g,"&lt;").replace(/>/g,"&gt;").replace(/"/g,"&quot;").replace(/'/g,"&#39;");
}
async function limitedAction(db: D1Database, scope: "verification_resend" | "password_reset_request", email: string, ip: string): Promise<boolean> {
  const key = await digest(`${scope}|${email}|${ip}`);
  const now = Date.now();
  const windowMs = 60 * 60 * 1000;
  const row = await db.prepare(`
    INSERT INTO auth_action_rate_limits(scope,key_hash,window_started_at,attempt_count) VALUES(?,?,?,1)
    ON CONFLICT(scope,key_hash) DO UPDATE SET
      attempt_count=CASE WHEN window_started_at<=? THEN 1 ELSE attempt_count+1 END,
      window_started_at=CASE WHEN window_started_at<=? THEN excluded.window_started_at ELSE window_started_at END
    RETURNING attempt_count
  `).bind(scope,key,now,now-windowMs,now-windowMs).first<{attempt_count:number}>();
  return Number(row?.attempt_count ?? 6) <= 5;
}
async function issueActionToken(db: D1Database,userId: string,purpose: "email_verification" | "password_reset",ttlSeconds: number): Promise<string> {
  const raw = b64(crypto.getRandomValues(new Uint8Array(32)));
  const hash = await digest(raw);
  const now = new Date().toISOString();
  const expires = new Date(Date.now()+ttlSeconds*1000).toISOString();
  await db.batch([
    db.prepare("UPDATE auth_action_tokens SET consumed_at=? WHERE user_id=? AND purpose=? AND consumed_at IS NULL")
      .bind(now,userId,purpose),
    db.prepare("INSERT INTO auth_action_tokens(id,user_id,purpose,token_hash,expires_at) VALUES(?,?,?,?,?)")
      .bind(crypto.randomUUID(),userId,purpose,hash,expires),
  ]);
  return raw;
}
async function sendAuthEmail(env: Env,to: string,subject: string,html: string): Promise<boolean> {
  if (!env.RESEND_API_KEY || !env.AUTH_MAIL_FROM) return false;
  try {
    const response = await fetch("https://api.resend.com/emails",{
      method:"POST",
      headers:{
        "authorization":`Bearer ${env.RESEND_API_KEY}`,
        "content-type":"application/json",
      },
      body:JSON.stringify({from:env.AUTH_MAIL_FROM,to:[to],subject,html}),
    });
    return response.ok;
  } catch {
    return false;
  }
}

// Keep the public response identical for existing and new addresses.
function signupAccepted(): Response {
  return reply(202, { account: { status: "pending_verification" }, emailVerification: "pending" });
}

async function signup(req: Request, env: Env): Promise<Response> {
  if (!originAllowed(req, env)) return error(403, "ORIGIN_NOT_ALLOWED");
  if (!env.DB) return error(503, "AUTH_DATABASE_UNAVAILABLE");
  const data = await body(req);
  if (!data) return error(400, "INVALID_JSON");
  const email = emailValue(data.email);
  const name = typeof data.fullName === "string" ? data.fullName.trim() : "";
  const companyName = typeof data.companyName === "string" ? data.companyName.trim().slice(0,120) : "";
  const password = typeof data.password === "string" ? data.password : "";
  if (!email || name.length < 2 || name.length > 100 || password.length < 12 || password.length > 128) return error(400, "INVALID_SIGNUP_INPUT");
  if (!await limited(env.DB, "signup", email, req.headers.get("cf-connecting-ip") ?? "unknown")) return error(429, "TOO_MANY_ATTEMPTS");
  // Do equivalent password work for existing and new addresses to reduce timing-based account enumeration.
  const passHash = await hashPassword(password);
  if (await env.DB.prepare("SELECT id FROM users WHERE email_normalized=?").bind(email).first()) {
    return signupAccepted();
  }
  const userId = crypto.randomUUID();
  const tenantId = crypto.randomUUID();
  try {
    await env.DB.batch([
      env.DB.prepare("INSERT INTO users(id,email_normalized,full_name,password_hash,status) VALUES(?,?,?,?,'pending')").bind(userId,email,name,passHash),
      env.DB.prepare("INSERT INTO tenants(id,display_name,status) VALUES(?,?,'pending')").bind(tenantId,companyName || (name+" workspace")),
      env.DB.prepare("INSERT INTO tenant_memberships(tenant_id,user_id,role,status) VALUES(?,?,'owner','active')").bind(tenantId,userId),
    ]);
  } catch (cause) {
    const message = cause instanceof Error ? cause.message : String(cause);
    if (/UNIQUE constraint failed: users\.email_normalized/i.test(message)) {
      return signupAccepted();
    }
    throw cause;
  }
  if (env.RESEND_API_KEY && env.AUTH_MAIL_FROM && env.APP_ORIGIN) {
    const token = await issueActionToken(env.DB,userId,"email_verification",24*60*60);
    const link = new URL("/verify-email",env.APP_ORIGIN);
    link.searchParams.set("token",token);
    const sent = await sendAuthEmail(env,email,"Verify your QABS account",
      `<p>Hello ${escapeHtml(name)},</p><p>Confirm your email to activate your QABS account.</p><p><a href="${escapeHtml(link.toString())}">Verify email</a></p><p>This link expires in 24 hours.</p>`);
    if (!sent) await env.DB.prepare("UPDATE auth_action_tokens SET consumed_at=? WHERE token_hash=?")
      .bind(new Date().toISOString(),await digest(token)).run();
  }
  return signupAccepted();
}
async function login(req: Request, env: Env): Promise<Response> {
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
  `).bind(email).first<{id:string;email_normalized:string;full_name:string;password_hash:string;status:string;email_verified_at:string|null;role:string}>();
  // Perform a password derivation for unknown addresses too; never reveal account state in the response.
  const passwordMatches = user
    ? await checkPassword(password,user.password_hash)
    : await hashPassword(password).then(() => false);
  if (!user || user.status !== "active" || !user.email_verified_at || !passwordMatches) return error(401,"INVALID_CREDENTIALS_OR_UNVERIFIED_ACCOUNT");
  const raw = b64(crypto.getRandomValues(new Uint8Array(32)));
  const tokenHash = await digest(raw);
  const expires = new Date(Date.now()+TTL*1000).toISOString();
  await env.DB.prepare("INSERT INTO sessions(id,user_id,token_hash,expires_at) VALUES(?,?,?,?)")
    .bind(crypto.randomUUID(),user.id,tokenHash,expires).run();
  return reply(200,{user:{id:user.id,email:user.email_normalized,fullName:user.full_name,role:user.role},session:{expiresAt:expires}},
    {"set-cookie":cookieHeader(raw,TTL)});
}
async function me(req: Request, env: Env): Promise<Response> {
  if (!env.DB) return error(503,"AUTH_DATABASE_UNAVAILABLE");
  const raw = cookie(req);
  if (!raw || raw.length < 32) return error(401,"UNAUTHENTICATED");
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
  return user ? reply(200,{user}) : error(401,"UNAUTHENTICATED");
}

async function resendVerification(req: Request,env: Env): Promise<Response> {
  if (!originAllowed(req,env)) return error(403,"ORIGIN_NOT_ALLOWED");
  if (!env.DB) return error(503,"AUTH_DATABASE_UNAVAILABLE");
  const data=await body(req);
  const email=emailValue(data?.email);
  if (!email) return error(400,"INVALID_EMAIL");
  const ip=req.headers.get("cf-connecting-ip") ?? "unknown";
  if (!await limitedAction(env.DB,"verification_resend",email,ip)) return error(429,"TOO_MANY_ATTEMPTS");
  const user=await env.DB.prepare("SELECT id,full_name FROM users WHERE email_normalized=? AND status='pending' AND email_verified_at IS NULL")
    .bind(email).first<{id:string;full_name:string}>();
  if (user && env.RESEND_API_KEY && env.AUTH_MAIL_FROM && env.APP_ORIGIN) {
    const token=await issueActionToken(env.DB,user.id,"email_verification",24*60*60);
    const link=new URL("/verify-email",env.APP_ORIGIN);
    link.searchParams.set("token",token);
    const sent=await sendAuthEmail(env,email,"Verify your QABS account",
      `<p>Hello ${escapeHtml(user.full_name)},</p><p><a href="${escapeHtml(link.toString())}">Verify email</a></p><p>This link expires in 24 hours.</p>`);
    if (!sent) await env.DB.prepare("UPDATE auth_action_tokens SET consumed_at=? WHERE token_hash=?")
      .bind(new Date().toISOString(),await digest(token)).run();
  }
  return reply(202,{ok:true,message:"If the account can receive a verification email, instructions will be sent."});
}
async function requestPasswordReset(req: Request,env: Env): Promise<Response> {
  if (!originAllowed(req,env)) return error(403,"ORIGIN_NOT_ALLOWED");
  if (!env.DB) return error(503,"AUTH_DATABASE_UNAVAILABLE");
  const data=await body(req);
  const email=emailValue(data?.email);
  if (!email) return error(400,"INVALID_EMAIL");
  const ip=req.headers.get("cf-connecting-ip") ?? "unknown";
  if (!await limitedAction(env.DB,"password_reset_request",email,ip)) return error(429,"TOO_MANY_ATTEMPTS");
  const user=await env.DB.prepare("SELECT id,full_name FROM users WHERE email_normalized=? AND status='active' AND email_verified_at IS NOT NULL")
    .bind(email).first<{id:string;full_name:string}>();
  if (user && env.RESEND_API_KEY && env.AUTH_MAIL_FROM && env.APP_ORIGIN) {
    const token=await issueActionToken(env.DB,user.id,"password_reset",30*60);
    const link=new URL("/reset-password",env.APP_ORIGIN);
    link.searchParams.set("token",token);
    const sent=await sendAuthEmail(env,email,"Reset your QABS password",
      `<p>Hello ${escapeHtml(user.full_name)},</p><p><a href="${escapeHtml(link.toString())}">Reset password</a></p><p>This link expires in 30 minutes. If you did not request this, ignore this email.</p>`);
    if (!sent) await env.DB.prepare("UPDATE auth_action_tokens SET consumed_at=? WHERE token_hash=?")
      .bind(new Date().toISOString(),await digest(token)).run();
  }
  return reply(202,{ok:true,message:"If the account exists and can receive email, reset instructions will be sent."});
}

async function verifyEmail(req: Request, env: Env): Promise<Response> {
  if (!originAllowed(req, env)) return error(403,"ORIGIN_NOT_ALLOWED");
  if (!env.DB) return error(503,"AUTH_DATABASE_UNAVAILABLE");
  const data = await body(req);
  const token = typeof data?.token === "string" ? data.token : "";
  if (token.length < 32 || token.length > 128) return error(400,"INVALID_VERIFICATION_TOKEN");
  const tokenHash = await digest(token);
  const now = new Date().toISOString();
  const results = await env.DB.batch([
    env.DB.prepare(`UPDATE users SET status='active', email_verified_at=?, updated_at=? WHERE id=(
      SELECT user_id FROM auth_action_tokens
      WHERE token_hash=? AND purpose='email_verification' AND consumed_at IS NULL AND expires_at>?
    ) AND status='pending'`).bind(now,now,tokenHash,now),
    env.DB.prepare(`UPDATE tenants SET status='active', updated_at=? WHERE id IN (
      SELECT tenant_id FROM tenant_memberships WHERE user_id=(
        SELECT user_id FROM auth_action_tokens
        WHERE token_hash=? AND purpose='email_verification' AND consumed_at IS NULL AND expires_at>?
      )
    ) AND status='pending'`).bind(now,tokenHash,now),
    env.DB.prepare(`UPDATE auth_action_tokens SET consumed_at=? WHERE token_hash=?
      AND purpose='email_verification' AND consumed_at IS NULL AND expires_at>?`).bind(now,tokenHash,now),
  ]);
  if (Number(results[0]?.meta?.changes ?? 0) !== 1 || Number(results[2]?.meta?.changes ?? 0) !== 1) {
    return error(400,"INVALID_OR_EXPIRED_VERIFICATION_TOKEN");
  }
  return reply(200,{ok:true,emailVerified:true});
}
async function resetPassword(req: Request, env: Env): Promise<Response> {
  if (!originAllowed(req, env)) return error(403,"ORIGIN_NOT_ALLOWED");
  if (!env.DB) return error(503,"AUTH_DATABASE_UNAVAILABLE");
  const data = await body(req);
  const token = typeof data?.token === "string" ? data.token : "";
  const password = typeof data?.password === "string" ? data.password : "";
  if (token.length < 32 || token.length > 128 || password.length < 12 || password.length > 128) {
    return error(400,"INVALID_PASSWORD_RESET_INPUT");
  }
  const tokenHash = await digest(token);
  const tokenRecord = await env.DB.prepare(`SELECT user_id FROM auth_action_tokens
    WHERE token_hash=? AND purpose='password_reset' AND consumed_at IS NULL AND expires_at>?`)
    .bind(tokenHash,new Date().toISOString()).first<{user_id:string}>();
  if (!tokenRecord) return error(400,"INVALID_OR_EXPIRED_RESET_TOKEN");
  const now = new Date().toISOString();
  const passHash = await hashPassword(password);
  const results = await env.DB.batch([
    env.DB.prepare(`UPDATE users SET password_hash=?, updated_at=? WHERE id=(
      SELECT user_id FROM auth_action_tokens
      WHERE token_hash=? AND purpose='password_reset' AND consumed_at IS NULL AND expires_at>?
    ) AND status='active' AND email_verified_at IS NOT NULL`).bind(passHash,now,tokenHash,now),
    env.DB.prepare(`UPDATE sessions SET revoked_at=? WHERE user_id=(
      SELECT user_id FROM auth_action_tokens
      WHERE token_hash=? AND purpose='password_reset' AND consumed_at IS NULL AND expires_at>?
    ) AND revoked_at IS NULL`).bind(now,tokenHash,now),
    env.DB.prepare(`UPDATE auth_action_tokens SET consumed_at=? WHERE token_hash=?
      AND purpose='password_reset' AND consumed_at IS NULL AND expires_at>?`).bind(now,tokenHash,now),
  ]);
  if (Number(results[0]?.meta?.changes ?? 0) !== 1 || Number(results[2]?.meta?.changes ?? 0) !== 1) {
    return error(400,"INVALID_OR_EXPIRED_RESET_TOKEN");
  }
  return reply(200,{ok:true,passwordChanged:true,sessionsRevoked:true});
}
async function logout(req: Request, env: Env): Promise<Response> {
  if (!originAllowed(req, env)) return error(403,"ORIGIN_NOT_ALLOWED");
  if (!env.DB) return error(503,"AUTH_DATABASE_UNAVAILABLE");
  const raw = cookie(req);
  if (raw) await env.DB.prepare("UPDATE sessions SET revoked_at=strftime('%Y-%m-%dT%H:%M:%fZ','now') WHERE token_hash=? AND revoked_at IS NULL")
    .bind(await digest(raw)).run();
  return reply(200,{ok:true},{"set-cookie":cookieHeader("",0)});
}


async function authenticatedUserId(req: Request, env: Env): Promise<string | null> {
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
  `).bind(await digest(raw)).first<{user_id:string}>();
  return row?.user_id ?? null;
}

async function activeTenantForUser(db: D1Database, userId: string): Promise<{ tenantId: string | null; ambiguous: boolean }> {
  const memberships = await db.prepare(`
    SELECT tm.tenant_id
    FROM tenant_memberships tm
    JOIN tenants t ON t.id=tm.tenant_id
    WHERE tm.user_id=? AND tm.status='active' AND t.status='active'
    ORDER BY tm.created_at ASC
    LIMIT 2
  `).bind(userId).all<{tenant_id:string}>();
  if (memberships.results.length > 1) return { tenantId: null, ambiguous: true };
  return { tenantId: memberships.results[0]?.tenant_id ?? null, ambiguous: false };
}

async function serviceRequests(req: Request, env: Env): Promise<Response> {
  if (!env.DB) return error(503,"REQUESTS_DATABASE_UNAVAILABLE");
  const userId = await authenticatedUserId(req,env);
  if (!userId) return error(401,"UNAUTHENTICATED");

  // Only explicitly privileged platform administrators may inspect cross-tenant requests.
  // Support, compliance and general staff roles remain tenant-scoped until granular
  // resource permissions and audited assignment workflows are implemented.
  const platformAdmin = await env.DB.prepare(`
    SELECT 1 AS allowed FROM platform_role_assignments
    WHERE user_id=? AND status='active' AND role IN ('admin','super_admin')
    LIMIT 1
  `).bind(userId).first<{allowed:number}>();
  const canReadAll = platformAdmin?.allowed === 1;

  if (req.method === "GET") {
    const url = new URL(req.url);
    const limit = Math.min(100,Math.max(1,Number(url.searchParams.get("limit") ?? 50) || 50));
    if (canReadAll) {
      const result = await env.DB.prepare(`
        SELECT id,tenant_id,service_code,status,payload_json,created_at,updated_at
        FROM service_requests ORDER BY created_at DESC LIMIT ?
      `).bind(limit).all();
      return reply(200,{requests: result.results});
    }
    const membership = await activeTenantForUser(env.DB,userId);
    if (membership.ambiguous) return error(409,"ACTIVE_TENANT_SELECTION_REQUIRED");
    if (!membership.tenantId) return error(403,"ACTIVE_TENANT_REQUIRED");
    const result = await env.DB.prepare(`
      SELECT id,tenant_id,service_code,status,payload_json,created_at,updated_at
      FROM service_requests WHERE tenant_id=? ORDER BY created_at DESC LIMIT ?
    `).bind(membership.tenantId,limit).all();
    return reply(200,{requests:result.results});
  }

  if (req.method !== "POST") return error(405,"METHOD_NOT_ALLOWED");
  if (!originAllowed(req,env)) return error(403,"ORIGIN_NOT_ALLOWED");
  const data = await body(req);
  if (!data) return error(400,"INVALID_JSON");
  if (Object.keys(data).some(key => key !== "serviceCode" && key !== "payload" && key !== "attemptId")) {
    return error(400,"UNSUPPORTED_REQUEST_FIELD");
  }
  const serviceCode = typeof data.serviceCode === "string" ? data.serviceCode.trim() : "";
  const attemptId = typeof data.attemptId === "string" ? data.attemptId.trim() : "";
  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(attemptId)) return error(400,"INVALID_ATTEMPT_ID");
  const allowedServices = new Set(["formation","compliance","store","payment_setup","identity","development","marketing","consulting","digital","qabs_ai"]);
  if (!allowedServices.has(serviceCode)) return error(400,"INVALID_SERVICE_CODE");
  const payload = data.payload;
  if (!payload || typeof payload !== "object" || Array.isArray(payload)) return error(400,"INVALID_REQUEST_PAYLOAD");
  const payloadJson = JSON.stringify(payload);
  if (enc.encode(payloadJson).byteLength > 6144) return error(413,"REQUEST_PAYLOAD_TOO_LARGE");
  const membership = await activeTenantForUser(env.DB,userId);
  if (membership.ambiguous) return error(409,"ACTIVE_TENANT_SELECTION_REQUIRED");
  if (!membership.tenantId) return error(403,"ACTIVE_TENANT_REQUIRED");
  const id = crypto.randomUUID();
  const inserted = await env.DB.prepare(`
    INSERT OR IGNORE INTO service_requests(id,tenant_id,service_code,status,payload_json,idempotency_key)
    VALUES(?,?,?,'submitted',?,?)
  `).bind(id,membership.tenantId,serviceCode,payloadJson,attemptId).run() as { meta?: { changes?: number } };
  const created = await env.DB.prepare(`
    SELECT id,tenant_id,service_code,status,payload_json,created_at,updated_at
    FROM service_requests WHERE tenant_id=? AND idempotency_key=? LIMIT 1
  `).bind(membership.tenantId,attemptId).first();
  if (!created) return error(500,"REQUEST_CREATE_FAILED");
  // A key can only be replayed with the exact same serialized request.
  if (created.service_code !== serviceCode || created.payload_json !== payloadJson) {
    return error(409,"IDEMPOTENCY_KEY_CONFLICT");
  }
  return reply(Number(inserted?.meta?.changes ?? 0) > 0 ? 201 : 200,{request:created});
}

export default {
  async fetch(req: Request, env: Env): Promise<Response> {
    const url = new URL(req.url);
    if (url.pathname === "/healthz" || url.pathname === "/api/v1/health") {
      return req.method === "GET"
        ? reply(200,{service:"qabs-worker-api",status:"ok",environment:env.APP_ENV ?? "isolated-foundation",version:"0.2.0"})
        : error(405,"METHOD_NOT_ALLOWED");
    }
    if (url.pathname === "/api/v1/requests") return serviceRequests(req,env);
    if (url.pathname === "/api/v1/auth/signup") return req.method === "POST" ? signup(req,env) : error(405,"METHOD_NOT_ALLOWED");
    if (url.pathname === "/api/v1/auth/login") return req.method === "POST" ? login(req,env) : error(405,"METHOD_NOT_ALLOWED");
    if (url.pathname === "/api/v1/auth/me") return req.method === "GET" ? me(req,env) : error(405,"METHOD_NOT_ALLOWED");
    if (url.pathname === "/api/v1/auth/logout") return req.method === "POST" ? logout(req,env) : error(405,"METHOD_NOT_ALLOWED");
    if (url.pathname === "/api/v1/auth/verify-email") return req.method === "POST" ? verifyEmail(req,env) : error(405,"METHOD_NOT_ALLOWED");
    if (url.pathname === "/api/v1/auth/verification/resend") return req.method === "POST" ? resendVerification(req,env) : error(405,"METHOD_NOT_ALLOWED");
    if (url.pathname === "/api/v1/auth/password/forgot") return req.method === "POST" ? requestPasswordReset(req,env) : error(405,"METHOD_NOT_ALLOWED");
    if (url.pathname === "/api/v1/auth/password/reset") return req.method === "POST" ? resetPassword(req,env) : error(405,"METHOD_NOT_ALLOWED");
    return error(404,"NOT_FOUND");
  },
};
