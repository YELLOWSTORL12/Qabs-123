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
async function handleStoreReviewQueue(request, env) {
  if (!env.DB) return json({ error: 'auth_database_unavailable' }, 503);
  const row = await currentSession(request, env);
  if (!row) return json({ error: 'authentication_required' }, 401);
  if (!['owner', 'admin'].includes(row.role)) return json({ error: 'store_review_forbidden' }, 403);
  const result = await env.DB.prepare(
    "SELECT id,owner_user_id,name,slug,status,review_note,created_at,updated_at FROM stores WHERE status IN ('submitted','approved','published','changes_requested','rejected','suspended') ORDER BY CASE status WHEN 'submitted' THEN 0 ELSE 1 END,updated_at ASC LIMIT 100"
  ).all();
  return json({ stores: result.results || [] });
}
// Fail closed: every reviewer mutation requires an allowed Origin even when the
// D1 binding is missing, so a misconfigured environment can never accept a
// cross-site POST. The database check happens after origin/CSRF validation.
async function requireStoreReviewer(request, env) {
  if (!originAllowed(request, env)) return { error: json({ error: 'origin_not_allowed' }, 403) };
  if (!env.DB) return { error: json({ error: 'auth_database_unavailable' }, 503) };
  const auth = await mutationSession(request, env);
  if (auth.error) return auth;
  if (!['owner', 'admin'].includes(auth.row.role)) return { error: json({ error: 'store_review_forbidden' }, 403) };
  return auth;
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
async function handleRegister(request, env) {
  if (!originAllowed(request, env)) return json({ error: 'origin_not_allowed' }, 403);
  // Fail closed: public signup stays disabled until email verification is implemented and tested.
  return json({ error: 'registration_disabled_until_email_verification' }, 503);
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

const INVOICE_STATUSES = ['draft', 'open', 'paid', 'void', 'refunded', 'overdue'];
const REVIEWER_ROLES = ['owner', 'admin'];

export function validateInvoicesQuery(searchParams) {
  const limitRaw = searchParams.get('limit');
  let limit = 50;
  if (limitRaw !== null && limitRaw !== '') {
    limit = Number(limitRaw);
    if (!Number.isInteger(limit) || limit < 1 || limit > 100) return { ok: false, error: 'invalid_limit' };
  }
  const status = searchParams.get('status');
  if (status !== null && status !== '' && !INVOICE_STATUSES.includes(status)) return { ok: false, error: 'invalid_status' };
  return { ok: true, limit, status: status || null };
}

// Server-derived tenant scope only: the customer id always comes from the
// authenticated session row, never from client input. Reviewer roles may see
// every invoice; customers see only their own records.
function invoiceScopeSql(row) {
  if (REVIEWER_ROLES.includes(row.role)) return { where: '', params: [] };
  return { where: 'AND customer_user_id = ?', params: [row.id] };
}

async function handleListInvoices(request, env) {
  if (!env.DB) return json({ error: 'auth_database_unavailable' }, 503);
  const row = await currentSession(request, env);
  if (!row) return json({ error: 'authentication_required' }, 401);
  const query = validateInvoicesQuery(new URL(request.url).searchParams);
  if (!query.ok) return json({ error: query.error }, 400);
  const scope = invoiceScopeSql(row);
  const filters = [scope.where];
  const params = [...scope.params];
  if (query.status) { filters.push("AND status = ?"); params.push(query.status); }
  params.push(query.limit);
  const result = await env.DB.prepare(
    `SELECT id,invoice_number,currency,amount_minor,status,due_at,paid_at,created_at FROM invoices WHERE 1=1 ${filters.filter(Boolean).join(' ')} ORDER BY created_at DESC LIMIT ?`
  ).bind(...params).all();
  return json({ invoices: result.results || [] });
}

async function handleGetInvoice(request, env, invoiceId) {
  if (!env.DB) return json({ error: 'auth_database_unavailable' }, 503);
  const row = await currentSession(request, env);
  if (!row) return json({ error: 'authentication_required' }, 401);
  const scope = invoiceScopeSql(row);
  const invoice = await env.DB.prepare(
    `SELECT id,invoice_number,currency,amount_minor,status,due_at,paid_at,created_at FROM invoices WHERE id = ? ${scope.where}`
  ).bind(invoiceId, ...scope.params).first();
  if (!invoice) return json({ error: 'invoice_not_found' }, 404);
  return json({ invoice });
}
export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    if (request.method === 'OPTIONS') return new Response(null, { status: 204, headers: { 'Allow': 'GET, POST, PATCH, OPTIONS', 'Cache-Control': 'no-store' } });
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
    if (request.method === 'GET' && path === '/invoices') return handleListInvoices(request, env);
    const invoiceMatch = path.match(/^\/invoices\/([A-Za-z0-9-]+)$/);
    if (invoiceMatch && request.method === 'GET') return handleGetInvoice(request, env, invoiceMatch[1]);
    if (request.method === 'POST' && path === '/auth/register') return handleRegister(request, env);
    if (request.method === 'POST' && path === '/auth/login') return handleLogin(request, env);
    if (request.method === 'GET' && path === '/me') return handleMe(request, env);
    if (request.method === 'POST' && path === '/auth/logout') return handleLogout(request, env);
    if (request.method === 'POST' && path === '/auth/password/forgot') return json({ error: 'password_recovery_not_configured' }, 503);
    if (request.method === 'POST' && path === '/auth/password/reset') return json({ error: 'password_recovery_not_configured' }, 503);
    return json({ error: 'not_found' }, 404);
  }
};
