import { createPublicStorefrontHandler } from './publicStorefront.mjs';
import { handleGuestPreview } from './guestPreviewWorkspace.mjs';
import { createStoreMemberHandler, validateStoreMemberInput as validateStoreMemberInputImpl } from './adminPermissions.mjs';
import { createFinancialInstrumentHandler, validateFinancialInstrumentInput as validateFinancialInstrumentInputImpl } from './financeInstruments.mjs';
import { createOperationsHandler } from './operations.mjs';
import { createPaymentHandler } from './paymentGateway.mjs';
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
function randomHexToken(bytes = 32) {
  return Array.from(crypto.getRandomValues(new Uint8Array(bytes)), byte => byte.toString(16).padStart(2, '0')).join('');
}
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
export function validatePasswordResetInput(data) {
  if (!data || typeof data !== 'object' || Array.isArray(data)) return { ok: false, error: 'invalid_reset_input' };
  const token = typeof data.token === 'string' ? data.token.trim().toLowerCase() : '';
  const password = typeof data.password === 'string' ? data.password : '';
  if (!/^[a-f0-9]{64}$/.test(token)) return { ok: false, error: 'invalid_reset_token' };
  if (password.length < 12 || password.length > 128) return { ok: false, error: 'invalid_reset_password' };
  return { ok: true, token, password };
}

export async function hashPassword(password, salt = crypto.getRandomValues(new Uint8Array(16))) {
  const key = await crypto.subtle.importKey('raw', encoder.encode(password), 'PBKDF2', false, ['deriveBits']);
  const bits = await crypto.subtle.deriveBits({ name: 'PBKDF2', hash: 'SHA-256', salt, iterations: PASSWORD_ITERATIONS }, key, 256);
  return `pbkdf2-sha256$${PASSWORD_ITERATIONS}$${base64url(salt)}$${base64url(new Uint8Array(bits))}`;
}
function fromHex(value) {
  if (typeof value !== 'string' || !/^(?:[a-f0-9]{2})+$/i.test(value)) throw new Error('invalid_hex');
  return Uint8Array.from(value.match(/../g), part => parseInt(part, 16));
}
function constantTimeEqual(a, b) {
  if (typeof a !== 'string' || typeof b !== 'string' || a.length !== b.length) return false;
  let mismatch = 0;
  for (let index = 0; index < a.length; index++) mismatch |= a.charCodeAt(index) ^ b.charCodeAt(index);
  return mismatch === 0;
}
export async function verifyPassword(password, user) {
  if (typeof password !== 'string' || !user) return false;
  const legacyUser = typeof user === 'object' ? user : null;
  const stored = typeof user === 'string' ? user : String(user.password_hash || '');
  try {
    if (stored.startsWith('pbkdf2-sha256$')) {
      const [scheme, iterations, salt, expected] = stored.split('$');
      if (scheme !== 'pbkdf2-sha256' || Number(iterations) !== PASSWORD_ITERATIONS || !salt || !expected) return false;
      return constantTimeEqual(await hashPassword(password, fromBase64url(salt)), stored);
    }
    if (!legacyUser) return false;
    const iterations = Number(legacyUser.iterations);
    if (!/^[a-f0-9]{64}$/i.test(stored) || !Number.isInteger(iterations) || iterations < 100000 || iterations > 600000 || !legacyUser.salt) return false;
    const key = await crypto.subtle.importKey('raw', encoder.encode(password), 'PBKDF2', false, ['deriveBits']);
    const bits = await crypto.subtle.deriveBits({ name: 'PBKDF2', hash: 'SHA-256', salt: fromHex(legacyUser.salt), iterations }, key, 256);
    const candidate = Array.from(new Uint8Array(bits), byte => byte.toString(16).padStart(2, '0')).join('');
    return constantTimeEqual(candidate, stored.toLowerCase());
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
async function requireStoreReviewer(request, env) {
  const auth = await mutationSession(request, env);
  if (auth.error) return auth;
  if (!['owner', 'admin'].includes(auth.row.role)) return { error: json({ error: 'store_review_forbidden' }, 403) };
  return auth;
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

export function validateProductInput(data, { partial = false } = {}) {
  if (!data || typeof data !== 'object' || Array.isArray(data)) return { ok: false, error: 'invalid_json' };
  const title = data.title === undefined && partial ? undefined : typeof data.title === 'string' ? data.title.trim() : '';
  const description = data.description === undefined ? (partial ? undefined : '') : typeof data.description === 'string' ? data.description.trim() : null;
  const priceCents = data.price_cents === undefined && partial ? undefined : Number(data.price_cents);
  const stock = data.stock === undefined && partial ? undefined : Number(data.stock);
  const status = data.status === undefined && partial ? undefined : data.status;
  const sku = data.sku === undefined && partial ? undefined : typeof data.sku === 'string' ? data.sku.trim() : '';
  const barcode = data.barcode === undefined && partial ? undefined : typeof data.barcode === 'string' ? data.barcode.trim() : '';
  const category = data.category === undefined && partial ? undefined : typeof data.category === 'string' ? data.category.trim() : '';
  const productType = data.product_type === undefined && partial ? undefined : data.product_type;
  const costCents = data.cost_cents === undefined && partial ? undefined : data.cost_cents == null ? null : Number(data.cost_cents);
  const warehouse = data.warehouse === undefined && partial ? undefined : typeof data.warehouse === 'string' ? data.warehouse.trim() : '';
  if (title !== undefined && (!title || title.length > 180)) return { ok: false, error: 'invalid_product_title' };
  if (description !== undefined && (description === null || description.length > 5000)) return { ok: false, error: 'invalid_product_description' };
  if (priceCents !== undefined && (!Number.isSafeInteger(priceCents) || priceCents < 0 || priceCents > 100000000)) return { ok: false, error: 'invalid_product_price' };
  if (stock !== undefined && (!Number.isSafeInteger(stock) || stock < 0 || stock > 1000000)) return { ok: false, error: 'invalid_product_stock' };
  if (status !== undefined && !['draft', 'published', 'archived'].includes(status)) return { ok: false, error: 'invalid_product_status' };
  if (sku !== undefined && sku.length > 64) return { ok: false, error: 'invalid_product_sku' };
  if (barcode !== undefined && barcode.length > 64) return { ok: false, error: 'invalid_product_barcode' };
  if (category !== undefined && category.length > 100) return { ok: false, error: 'invalid_product_category' };
  if (productType !== undefined && !['physical','digital'].includes(productType)) return { ok: false, error: 'invalid_product_type' };
  if (costCents !== undefined && costCents !== null && (!Number.isSafeInteger(costCents) || costCents < 0 || costCents > 100000000)) return { ok: false, error: 'invalid_product_cost' };
  if (warehouse !== undefined && warehouse.length > 120) return { ok: false, error: 'invalid_product_warehouse' };
  if (!partial && (title === undefined || priceCents === undefined || stock === undefined)) return { ok: false, error: 'missing_product_fields' };
  if (partial && [title, description, priceCents, stock, status, sku, barcode, category, productType, costCents, warehouse].every(v => v === undefined)) return { ok: false, error: 'empty_product_update' };
  return { ok: true, values: { title, description, priceCents, stock, status, sku, barcode, category, productType, costCents, warehouse } };
}
async function ensureProductSchema(db) {
  await db.prepare(`CREATE TABLE IF NOT EXISTS store_products (
    id TEXT PRIMARY KEY,
    store_id TEXT NOT NULL REFERENCES stores(id) ON DELETE CASCADE,
    owner_user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
    title TEXT NOT NULL CHECK(length(title) BETWEEN 1 AND 180),
    description TEXT NOT NULL DEFAULT '',
    sku TEXT,
    barcode TEXT,
    category TEXT,
    product_type TEXT NOT NULL DEFAULT 'physical' CHECK(product_type IN ('physical','digital')),
    cost_cents INTEGER,
    warehouse TEXT,
    price_cents NOT NULL CHECK(price_cents BETWEEN 0 AND 100000000),
    stock INTEGER NOT NULL DEFAULT 0 CHECK(stock BETWEEN 0 AND 1000000),
    currency TEXT NOT NULL DEFAULT 'USD' CHECK(length(currency)=3),
    status TEXT NOT NULL DEFAULT 'draft' CHECK(status IN ('draft','published','archived')),
    revision INTEGER NOT NULL DEFAULT 1,
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL
  )`).run();
  await db.prepare('CREATE INDEX IF NOT EXISTS idx_store_products_owner_store_updated ON store_products(owner_user_id,store_id,updated_at DESC)').run();
  await db.prepare('CREATE UNIQUE INDEX IF NOT EXISTS idx_store_products_store_sku ON store_products(store_id,sku) WHERE sku IS NOT NULL AND sku <> \'\'').run();
}
async function productStoreAccess(db, userId, storeId) {
  return db.prepare('SELECT id FROM stores WHERE id=? AND owner_user_id=?').bind(storeId, userId).first();
}
async function handleProducts(request, env, storeId) {
  if (!env.DB) return json({ error: 'database_unavailable' }, 503);
  const user = await currentSession(request, env);
  if (!user) return json({ error: 'authentication_required' }, 401);
  await ensureProductSchema(env.DB);
  const access = await requireScopedStore(request, env, storeId, request.method !== 'GET', request.method === 'GET' ? 'products.read' : 'products.manage');
  if (access.error) return access.error;
  if (request.method === 'GET') {
    const result = await env.DB.prepare('SELECT id,store_id,title,description,sku,barcode,category,product_type,cost_cents,warehouse,price_cents,stock,currency,status,revision,created_at,updated_at FROM store_products WHERE store_id=? ORDER BY updated_at DESC LIMIT 100').bind(storeId).all();
    return json({ products: result.results || [] });
  }
  if (request.method === 'POST') {
    const auth = await mutationSession(request, env);
    if (auth.error) return auth.error;
    const valid = validateProductInput(await readJson(request));
    if (!valid.ok) return json({ error: valid.error }, 400);
    const { title, description, sku, barcode, category, productType, costCents, warehouse, priceCents, stock, status } = valid.values;
    const id = crypto.randomUUID(), now = new Date().toISOString();
    await env.DB.prepare('INSERT INTO store_products(id,store_id,owner_user_id,title,description,sku,barcode,category,product_type,cost_cents,warehouse,price_cents,stock,status,created_at,updated_at) VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)').bind(id, storeId, access.row.id, title, description || '', sku || null, barcode || null, category || null, productType || 'physical', costCents ?? null, warehouse || null, priceCents, stock, status || 'draft', now, now).run();
    await env.DB.prepare("INSERT INTO audit_events(id,actor_user_id,action,resource_type,resource_id,outcome) VALUES(?,?,'product.create','product',?,'success')").bind(crypto.randomUUID(), access.row.id, id).run();
    const product = await env.DB.prepare('SELECT id,store_id,title,description,sku,barcode,category,product_type,cost_cents,warehouse,price_cents,stock,currency,status,revision,created_at,updated_at FROM store_products WHERE id=? AND store_id=?').bind(id, storeId).first();
    return json({ product }, 201);
  }
  return json({ error: 'method_not_allowed' }, 405, { Allow: 'GET, POST' });
}
async function handleProductUpdate(request, env, storeId, productId) {
  const auth = await requireScopedStore(request, env, storeId, true, 'products.manage');
  if (auth.error) return auth.error;
  await ensureProductSchema(env.DB);
  const valid = validateProductInput(await readJson(request), { partial: true });
  if (!valid.ok) return json({ error: valid.error }, 400);
  const data = valid.values, revision = Number(request.headers.get('If-Match'));
  if (!Number.isSafeInteger(revision) || revision < 1) return json({ error: 'product_revision_required' }, 428);
  const existing = await env.DB.prepare('SELECT id FROM store_products WHERE id=? AND store_id=?').bind(productId, storeId).first();
  if (!existing) return json({ error: 'product_not_found' }, 404);
  const now = new Date().toISOString();
  const updated = await env.DB.prepare(`UPDATE store_products SET
    title=COALESCE(?,title), description=COALESCE(?,description), sku=COALESCE(?,sku), barcode=COALESCE(?,barcode), category=COALESCE(?,category), product_type=COALESCE(?,product_type), cost_cents=COALESCE(?,cost_cents), warehouse=COALESCE(?,warehouse), price_cents=COALESCE(?,price_cents),
    stock=COALESCE(?,stock), status=COALESCE(?,status), revision=revision+1, updated_at=?
    WHERE id=? AND store_id=? AND revision=?
    RETURNING id,store_id,title,description,sku,barcode,category,product_type,cost_cents,warehouse,price_cents,stock,currency,status,revision,created_at,updated_at`
  ).bind(data.title ?? null, data.description ?? null, data.sku ?? null, data.barcode ?? null, data.category ?? null, data.productType ?? null, data.costCents ?? null, data.warehouse ?? null, data.priceCents ?? null, data.stock ?? null, data.status ?? null, now, productId, storeId, revision).first();
  if (!updated) return json({ error: 'product_revision_conflict' }, 409);
  await env.DB.prepare("INSERT INTO audit_events(id,actor_user_id,action,resource_type,resource_id,outcome) VALUES(?,?,'product.update','product',?,'success')").bind(crypto.randomUUID(), auth.row.id, productId).run();
  return json({ product: updated });
}

async function scopedStore(db, session, storeId, permission = null) {
  if (!storeId || !session) return null;
  if (['owner', 'admin'].includes(session.role)) {
    return db.prepare('SELECT id,owner_user_id,name FROM stores WHERE id=?').bind(storeId).first();
  }
  return db.prepare(`SELECT s.id,s.owner_user_id,s.name FROM stores s
    WHERE s.id=? AND (s.owner_user_id=? OR EXISTS (
      SELECT 1 FROM store_member_permissions sm
      WHERE sm.store_id=s.id AND sm.user_id=? AND (? IS NULL OR sm.permission_key=?)
    ))`).bind(storeId, session.id, session.id, permission, permission).first();
}

async function requireScopedStore(request, env, storeId, mutate = false, permission = null) {
  if (mutate) {
    const auth = await mutationSession(request, env);
    if (auth.error) return auth;
    const store = await scopedStore(env.DB, auth.row, storeId, permission);
    if (!store) return { error: json({ error: 'store_not_found' }, 404) };
    return { row: auth.row, store };
  }
  if (!env.DB) return { error: json({ error: 'database_unavailable' }, 503) };
  const row = await currentSession(request, env);
  if (!row) return { error: json({ error: 'authentication_required' }, 401) };
  const store = await scopedStore(env.DB, row, storeId, permission);
  if (!store) return { error: json({ error: 'store_not_found' }, 404) };
  return { row, store };
}

export function validateCustomerInput(data, { partial = false } = {}) {
  if (!data || typeof data !== 'object' || Array.isArray(data)) return { ok: false, error: 'invalid_json' };
  const name = data.name === undefined && partial ? undefined : typeof data.name === 'string' ? data.name.trim() : '';
  const email = data.email === undefined && partial ? undefined : normalizeEmail(data.email);
  const phone = data.phone === undefined && partial ? undefined : typeof data.phone === 'string' ? data.phone.trim() : '';
  const country = data.country === undefined && partial ? undefined : typeof data.country === 'string' ? data.country.trim() : '';
  const city = data.city === undefined && partial ? undefined : typeof data.city === 'string' ? data.city.trim() : '';
  if (name !== undefined && (!name || name.length > 160)) return { ok: false, error: 'invalid_customer_name' };
  if (email !== undefined && !email) return { ok: false, error: 'invalid_customer_email' };
  if (phone !== undefined && phone.length > 40) return { ok: false, error: 'invalid_customer_phone' };
  if (country !== undefined && country.length > 80) return { ok: false, error: 'invalid_customer_country' };
  if (city !== undefined && city.length > 120) return { ok: false, error: 'invalid_customer_city' };
  if (!partial && (name === undefined || email === undefined)) return { ok: false, error: 'missing_customer_fields' };
  if (partial && [name,email,phone,country,city].every(v => v === undefined)) return { ok: false, error: 'empty_customer_update' };
  return { ok: true, values: { name, email, phone, country, city } };
}

async function handleStoreCustomerUpdate(request, env, storeId, customerId) {
  const auth = await requireScopedStore(request, env, storeId, true, 'customers.manage');
  if (auth.error) return auth.error;
  const valid = validateCustomerInput(await readJson(request), { partial: true });
  if (!valid.ok) return json({ error: valid.error }, 400);
  const revision = Number(request.headers.get('If-Match'));
  if (!Number.isSafeInteger(revision) || revision < 1) return json({ error: 'customer_revision_required' }, 428);
  const v = valid.values;
  const updated = await env.DB.prepare(`UPDATE store_customers SET
    name=COALESCE(?,name),email=COALESCE(?,email),phone=COALESCE(?,phone),country=COALESCE(?,country),city=COALESCE(?,city),
    revision=revision+1,updated_at=strftime('%Y-%m-%dT%H:%M:%fZ','now')
    WHERE id=? AND store_id=? AND revision=?
    RETURNING id,store_id,user_id,name,email,phone,country,city,orders_count,total_spent_minor,last_order_at,revision,created_at,updated_at`
  ).bind(v.name ?? null,v.email ?? null,v.phone ?? null,v.country ?? null,v.city ?? null,customerId,storeId,revision).first();
  if (!updated) return json({ error: 'customer_not_found_or_revision_conflict' }, 409);
  await env.DB.prepare("INSERT INTO audit_events(id,actor_user_id,action,resource_type,resource_id,outcome) VALUES(?,?,'customer.update','customer',?,'success')").bind(crypto.randomUUID(),auth.row.id,customerId).run();
  return json({ customer: updated });
}

async function handleStoreCustomers(request, env, storeId) {
  const auth = await requireScopedStore(request, env, storeId, request.method !== 'GET', request.method === 'GET' ? 'customers.read' : 'customers.manage');
  if (auth.error) return auth.error;
  if (request.method === 'GET') {
    const result = await env.DB.prepare(`SELECT id,store_id,user_id,name,email,phone,country,city,orders_count,total_spent_minor,last_order_at,revision,created_at,updated_at
      FROM store_customers WHERE store_id=? ORDER BY updated_at DESC LIMIT 200`).bind(storeId).all();
    return json({ customers: result.results || [] });
  }
  const data = await readJson(request);
  const name = typeof data?.name === 'string' ? data.name.trim() : '';
  const email = normalizeEmail(data?.email);
  if (!name || !email || name.length > 160) return json({ error: 'invalid_customer' }, 400);
  const existing = await env.DB.prepare('SELECT id FROM store_customers WHERE store_id=? AND email=? COLLATE NOCASE').bind(storeId, email).first();
  if (existing) return json({ error: 'customer_exists' }, 409);
  const id = crypto.randomUUID();
  const now = new Date().toISOString();
  await env.DB.prepare(`INSERT INTO store_customers(id,store_id,name,email,phone,country,city,created_at,updated_at)
    VALUES(?,?,?,?,?,?,?,?,?)`).bind(id, storeId, name, email,
      typeof data.phone === 'string' ? data.phone.trim() : null,
      typeof data.country === 'string' ? data.country.trim() : null,
      typeof data.city === 'string' ? data.city.trim() : null, now, now).run();
  await env.DB.prepare("INSERT INTO audit_events(id,actor_user_id,action,resource_type,resource_id,outcome) VALUES(?,?,'customer.create','customer',?,'success')").bind(crypto.randomUUID(), auth.row.id, id).run();
  const customer = await env.DB.prepare('SELECT * FROM store_customers WHERE id=?').bind(id).first();
  return json({ customer }, 201);
}

async function handleStoreOrders(request, env, storeId, orderId = null) {
  const auth = await requireScopedStore(request, env, storeId, request.method !== 'GET', request.method === 'GET' ? 'orders.read' : 'orders.manage');
  if (auth.error) return auth.error;
  if (request.method === 'GET') {
    const result = await env.DB.prepare(`SELECT id,store_id,customer_id,order_number,customer_name,customer_email,customer_country,currency,
      subtotal_minor,discount_minor,shipping_minor,tax_minor,total_minor,payment_gateway,payment_status,fulfillment_status,
      tracking_number,shipping_carrier,created_at,updated_at FROM store_orders WHERE store_id=? ORDER BY created_at DESC LIMIT 200`).bind(storeId).all();
    return json({ orders: result.results || [] });
  }
  if (request.method === 'POST' && !orderId) {
    const data = await readJson(request);
    const items = Array.isArray(data?.items) ? data.items : [];
    const email = normalizeEmail(data?.customer_email || data?.customerEmail);
    const customerName = typeof data?.customer_name === 'string' ? data.customer_name.trim() : '';
    const totalMinor = Number(data?.total_minor);
    if (!email || !customerName || !Number.isSafeInteger(totalMinor) || totalMinor < 0 || items.length > 100) return json({ error: 'invalid_order' }, 400);
    const idempotencyKey = String(data?.idempotency_key || request.headers.get('Idempotency-Key') || '').trim() || null;
    if (idempotencyKey) {
      const prior = await env.DB.prepare('SELECT id FROM store_orders WHERE store_id=? AND idempotency_key=?').bind(storeId, idempotencyKey).first();
      if (prior) return json({ order: await env.DB.prepare('SELECT * FROM store_orders WHERE id=?').bind(prior.id).first(), replayed: true });
    }
    let customer = data.customer_id ? await env.DB.prepare('SELECT id FROM store_customers WHERE id=? AND store_id=?').bind(String(data.customer_id), storeId).first() : null;
    const now = new Date().toISOString();
    const customerId = customer?.id || crypto.randomUUID();
    const orderIdNew = crypto.randomUUID();
    const orderNumber = `QBS-${Date.now().toString(36).toUpperCase()}-${randomToken(3).toUpperCase()}`;
    const statements = [];
    if (!customer) statements.push(env.DB.prepare(`INSERT INTO store_customers(id,store_id,name,email,orders_count,total_spent_minor,last_order_at)
      VALUES(?,?,?,?,0,0,?)`).bind(customerId, storeId, customerName, email, now));
    statements.push(env.DB.prepare(`INSERT INTO store_orders(id,store_id,customer_id,order_number,customer_name,customer_email,customer_country,currency,
      subtotal_minor,discount_minor,shipping_minor,tax_minor,total_minor,payment_gateway,payment_status,fulfillment_status,idempotency_key,created_at,updated_at)
      VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?, 'pending','unfulfilled',?,?,?)`).bind(
      orderIdNew, storeId, customerId, orderNumber, customerName, email,
      typeof data.customer_country === 'string' ? data.customer_country.trim() : null,
      typeof data.currency === 'string' ? data.currency.toUpperCase() : 'USD',
      Number.isSafeInteger(Number(data.subtotal_minor)) ? Number(data.subtotal_minor) : totalMinor,
      Number.isSafeInteger(Number(data.discount_minor)) ? Number(data.discount_minor) : 0,
      Number.isSafeInteger(Number(data.shipping_minor)) ? Number(data.shipping_minor) : 0,
      Number.isSafeInteger(Number(data.tax_minor)) ? Number(data.tax_minor) : 0,
      totalMinor,
      typeof data.payment_gateway === 'string' ? data.payment_gateway : null,
      idempotencyKey, now, now));
    for (const item of items) {
      const quantity = Number(item?.quantity), unit = Number(item?.unit_price_minor), lineTotal = Number(item?.total_minor ?? quantity * unit);
      if (!Number.isSafeInteger(quantity) || quantity < 1 || !Number.isSafeInteger(unit) || unit < 0 || !Number.isSafeInteger(lineTotal) || lineTotal < 0) return json({ error: 'invalid_order_item' }, 400);
      if (item?.product_id) {
        const product = await env.DB.prepare('SELECT id FROM store_products WHERE id=? AND store_id=?').bind(String(item.product_id), storeId).first();
        if (!product) return json({ error: 'order_item_product_not_found' }, 400);
      }
      statements.push(env.DB.prepare(`INSERT INTO store_order_items(id,order_id,product_id,title_snapshot,sku_snapshot,quantity,unit_price_minor,total_minor)
        VALUES(?,?,?,?,?,?,?,?)`).bind(crypto.randomUUID(), orderIdNew, item.product_id || null,
        String(item.title_snapshot || item.title || 'Item').slice(0, 180), item.sku_snapshot || item.sku || null, quantity, unit, lineTotal));
    }
    statements.push(env.DB.prepare("INSERT INTO audit_events(id,actor_user_id,action,resource_type,resource_id,outcome) VALUES(?,?,'order.create','order',?,'success')").bind(crypto.randomUUID(), auth.row.id, orderIdNew));
    await env.DB.batch(statements);
    await env.DB.prepare('UPDATE store_customers SET orders_count=orders_count+1,total_spent_minor=total_spent_minor+?,last_order_at=?,updated_at=? WHERE id=?').bind(totalMinor, now, now, customerId).run();
    return json({ order: await env.DB.prepare('SELECT * FROM store_orders WHERE id=?').bind(orderIdNew).first() }, 201);
  }
  if (request.method === 'PATCH' && orderId) {
    const data = await readJson(request);
    const paymentStatus = data?.payment_status;
    const fulfillmentStatus = data?.fulfillment_status;
    const validFulfillment = ['unfulfilled','processing','shipped','delivered','cancelled','returned'];
    if (paymentStatus !== undefined) return json({ error: 'payment_processing_disabled' }, 403);
    if (fulfillmentStatus !== undefined && !validFulfillment.includes(fulfillmentStatus)) return json({ error: 'invalid_order_status' }, 400);
    const updated = await env.DB.prepare(`UPDATE store_orders SET fulfillment_status=COALESCE(?,fulfillment_status),
      tracking_number=COALESCE(?,tracking_number),shipping_carrier=COALESCE(?,shipping_carrier),updated_at=? WHERE id=? AND store_id=?
      RETURNING *`).bind(fulfillmentStatus ?? null, data?.tracking_number ?? null, data?.shipping_carrier ?? null, new Date().toISOString(), orderId, storeId).first();
    if (!updated) return json({ error: 'order_not_found' }, 404);
    await env.DB.prepare(`INSERT INTO store_order_status_history(id,order_id,actor_user_id,payment_status,fulfillment_status,note)
      VALUES(?,?,?,?,?,?)`).bind(crypto.randomUUID(), orderId, auth.row.id, updated.payment_status, updated.fulfillment_status, data?.note || null).run();
    await env.DB.prepare("INSERT INTO audit_events(id,actor_user_id,action,resource_type,resource_id,outcome) VALUES(?,?,'order.status.update','order',?,'success')").bind(crypto.randomUUID(), auth.row.id, orderId).run();
    return json({ order: updated });
  }
  return json({ error: 'method_not_allowed' }, 405, { Allow: 'GET, POST, PATCH' });
}

async function handleInventory(request, env, storeId) {
  const auth = await requireScopedStore(request, env, storeId, request.method !== 'GET', request.method === 'GET' ? 'inventory.read' : 'inventory.manage');
  if (auth.error) return auth.error;
  if (request.method === 'GET') {
    const result = await env.DB.prepare(`SELECT id,product_id,actor_user_id,quantity_delta,reason,reference_type,reference_id,note,created_at
      FROM store_inventory_movements WHERE store_id=? ORDER BY created_at DESC LIMIT 300`).bind(storeId).all();
    return json({ movements: result.results || [] });
  }
  const data = await readJson(request);
  const productId = String(data?.product_id || ''), delta = Number(data?.quantity_delta);
  const allowedReasons = ['sale','return','restock','adjustment','reservation','release'];
  if (!productId || !Number.isSafeInteger(delta) || delta === 0 || !allowedReasons.includes(data?.reason)) return json({ error: 'invalid_inventory_movement' }, 400);
  const product = await env.DB.prepare('SELECT id,stock FROM store_products WHERE id=? AND store_id=?').bind(productId, storeId).first();
  if (!product) return json({ error: 'product_not_found' }, 404);
  const now = new Date().toISOString();
  const updated = await env.DB.prepare('UPDATE store_products SET stock=stock+?,revision=revision+1,updated_at=? WHERE id=? AND store_id=? AND stock+? >= 0 RETURNING id,stock,revision,updated_at').bind(delta, now, productId, storeId, delta).first();
  if (!updated) return json({ error: 'insufficient_stock' }, 409);
  const movementId = crypto.randomUUID();
  await env.DB.batch([
    env.DB.prepare(`INSERT INTO store_inventory_movements(id,store_id,product_id,actor_user_id,quantity_delta,reason,reference_type,reference_id,note)
      VALUES(?,?,?,?,?,?,?,?,?)`).bind(movementId, storeId, productId, auth.row.id, delta, data.reason, data.reference_type || null, data.reference_id || null, data.note || null),
    env.DB.prepare("INSERT INTO audit_events(id,actor_user_id,action,resource_type,resource_id,outcome) VALUES(?,?,'inventory.adjust','product',?,'success')").bind(crypto.randomUUID(), auth.row.id, productId)
  ]);
  return json({ movement: await env.DB.prepare('SELECT * FROM store_inventory_movements WHERE id=?').bind(movementId).first(), product: updated }, 201);
}

async function handleDiscounts(request, env, storeId, discountId = null) {
  const auth = await requireScopedStore(request, env, storeId, request.method !== 'GET', request.method === 'GET' ? 'discounts.read' : 'discounts.manage');
  if (auth.error) return auth.error;
  if (request.method === 'GET') {
    const result = await env.DB.prepare('SELECT * FROM store_discounts WHERE store_id=? ORDER BY updated_at DESC LIMIT 200').bind(storeId).all();
    return json({ discounts: result.results || [] });
  }
  const data = await readJson(request);
  if (request.method === 'POST') {
    const code = typeof data?.code === 'string' ? data.code.trim().toUpperCase() : '';
    const type = data?.discount_type;
    const value = Number(data?.value_minor_or_percent);
    if (!/^[A-Z0-9_-]{3,32}$/.test(code) || !['percentage','fixed'].includes(type) || !Number.isSafeInteger(value) || value <= 0 || (type === 'percentage' && value > 100)) return json({ error: 'invalid_discount' }, 400);
    const id = crypto.randomUUID();
    try {
      await env.DB.prepare(`INSERT INTO store_discounts(id,store_id,code,discount_type,value_minor_or_percent,min_order_minor,max_uses,expires_at,status)
        VALUES(?,?,?,?,?,?,?,?,?)`).bind(id, storeId, code, type, value, Number(data.min_order_minor) || 0, data.max_uses ?? null, data.expires_at || null, 'active').run();
    } catch { return json({ error: 'discount_exists_or_invalid' }, 409); }
    await env.DB.prepare("INSERT INTO audit_events(id,actor_user_id,action,resource_type,resource_id,outcome) VALUES(?,?,'discount.create','discount',?,'success')").bind(crypto.randomUUID(), auth.row.id, id).run();
    return json({ discount: await env.DB.prepare('SELECT * FROM store_discounts WHERE id=?').bind(id).first() }, 201);
  }
  if (request.method === 'PATCH' && discountId) {
    const status = data?.status;
    if (!['active','expired','paused'].includes(status)) return json({ error: 'invalid_discount_status' }, 400);
    const updated = await env.DB.prepare('UPDATE store_discounts SET status=?,updated_at=? WHERE id=? AND store_id=? RETURNING *').bind(status, new Date().toISOString(), discountId, storeId).first();
    if (!updated) return json({ error: 'discount_not_found' }, 404);
    await env.DB.prepare("INSERT INTO audit_events(id,actor_user_id,action,resource_type,resource_id,outcome) VALUES(?,?,'discount.update','discount',?,'success')").bind(crypto.randomUUID(), auth.row.id, discountId).run();
    return json({ discount: updated });
  }
  return json({ error: 'method_not_allowed' }, 405, { Allow: 'GET, POST, PATCH' });
}

async function handleShippingZones(request, env, storeId, zoneId = null) {
  const auth = await requireScopedStore(request, env, storeId, request.method !== 'GET', request.method === 'GET' ? 'shipping.read' : 'shipping.manage');
  if (auth.error) return auth.error;
  if (request.method === 'GET') {
    const result = await env.DB.prepare('SELECT * FROM store_shipping_zones WHERE store_id=? ORDER BY updated_at DESC').bind(storeId).all();
    return json({ zones: result.results || [] });
  }
  const data = await readJson(request);
  if (request.method === 'POST') {
    const name = typeof data?.name === 'string' ? data.name.trim() : '';
    const carrier = typeof data?.carrier === 'string' ? data.carrier.trim() : '';
    const rate = Number(data?.rate_minor);
    if (!name || !carrier || !Number.isSafeInteger(rate) || rate < 0) return json({ error: 'invalid_shipping_zone' }, 400);
    const id = crypto.randomUUID();
    await env.DB.prepare(`INSERT INTO store_shipping_zones(id,store_id,name,countries_json,carrier,rate_minor,free_above_minor,estimated_days,status)
      VALUES(?,?,?,?,?,?,?,?,?)`).bind(id, storeId, name, typeof data.countries_json === 'string' ? data.countries_json : '[]', carrier, rate, data.free_above_minor ?? null, data.estimated_days || null, 'active').run();
    return json({ zone: await env.DB.prepare('SELECT * FROM store_shipping_zones WHERE id=?').bind(id).first() }, 201);
  }
  if (request.method === 'PATCH' && zoneId) {
    const updated = await env.DB.prepare(`UPDATE store_shipping_zones SET name=COALESCE(?,name),carrier=COALESCE(?,carrier),rate_minor=COALESCE(?,rate_minor),
      free_above_minor=COALESCE(?,free_above_minor),estimated_days=COALESCE(?,estimated_days),status=COALESCE(?,status),updated_at=? WHERE id=? AND store_id=? RETURNING *`).bind(
      data?.name ?? null, data?.carrier ?? null, data?.rate_minor ?? null, data?.free_above_minor ?? null, data?.estimated_days ?? null, data?.status ?? null, new Date().toISOString(), zoneId, storeId).first();
    if (!updated) return json({ error: 'shipping_zone_not_found' }, 404);
    return json({ zone: updated });
  }
  return json({ error: 'method_not_allowed' }, 405, { Allow: 'GET, POST, PATCH' });
}

async function handleStoreDomains(request, env, storeId) {
  const auth = await requireScopedStore(request, env, storeId, request.method !== 'GET', request.method === 'GET' ? 'domains.read' : 'domains.manage');
  if (auth.error) return auth.error;
  if (request.method === 'GET') {
    const result = await env.DB.prepare('SELECT id,store_id,hostname,kind,status,verified_at,created_at,updated_at FROM store_domains WHERE store_id=? ORDER BY created_at DESC').bind(storeId).all();
    return json({ domains: result.results || [] });
  }
  const data = await readJson(request);
  const hostname = typeof data?.hostname === 'string' ? data.hostname.trim().toLowerCase() : '';
  if (!/^(?=.{1,253}$)([a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,63}$/.test(hostname)) return json({ error: 'invalid_domain' }, 400);
  const id = crypto.randomUUID();
  try {
    await env.DB.prepare(`INSERT INTO store_domains(id,store_id,hostname,kind,verification_token,status)
      VALUES(?,?,?,?,?,'pending')`).bind(id, storeId, hostname, 'custom', randomToken(24)).run();
  } catch { return json({ error: 'domain_already_registered' }, 409); }
  return json({ domain: await env.DB.prepare('SELECT id,store_id,hostname,kind,status,verified_at,created_at,updated_at FROM store_domains WHERE id=?').bind(id).first(), dnsVerification: 'pending' }, 201);
}

function profile(row) {
  return { id: row.id, email: row.email, displayName: row.display_name, businessName: row.business_name, businessType: row.business_type, role: row.role, csrfToken: row.csrf_token };
}
async function handleRegister(request, env) {
  if (!originAllowed(request, env)) return json({ error: 'origin_not_allowed' }, 403);
  if (env.APP_ENV !== 'preview' || env.PREVIEW_EMAIL_VERIFICATION_BYPASS !== 'true') return json({ error: 'registration_disabled_until_email_verification' }, 503);
  if (!env.DB) return json({ error: 'auth_database_unavailable' }, 503);
  const data = await readJson(request);
  const valid = validateRegistration(data);
  if (!valid.ok) return json({ error: valid.error }, 400);
  const ip = request.headers.get('CF-Connecting-IP') || 'unknown';
  if (!await rateLimit(env.DB, 'register-ip:' + ip, 5, 3600)) return json({ error: 'too_many_attempts' }, 429);
  if (!await rateLimit(env.DB, 'register-email:' + valid.email, 3, 3600)) return json({ error: 'too_many_attempts' }, 429);
  const existing = await env.DB.prepare('SELECT id FROM users WHERE email=? COLLATE NOCASE').bind(valid.email).first();
  if (existing) return json({ error: 'registration_unavailable' }, 409);
  const id = crypto.randomUUID();
  const passwordHash = await hashPassword(valid.password);
  const now = new Date().toISOString();
  try {
    await env.DB.batch([
      env.DB.prepare("INSERT INTO users(id,email,password_hash,salt,iterations,display_name,business_name,business_type,status,email_verified_at,created_at,updated_at) VALUES(?,?,?,?,?,?,?,?, 'active',NULL,?,?)").bind(id, valid.email, passwordHash, '', PASSWORD_ITERATIONS, valid.displayName, valid.businessName, valid.businessType, now, now),
      env.DB.prepare("INSERT INTO user_roles(user_id,role_id) VALUES(?, 'role_customer')").bind(id),
      env.DB.prepare("INSERT INTO audit_events(id,actor_user_id,action,resource_type,resource_id,outcome,metadata_json) VALUES(?,?,'auth.register.preview','user',?,'success',?)").bind(crypto.randomUUID(), id, id, JSON.stringify({ emailVerificationBypassed: true, environment: 'preview' }))
    ]);
  } catch (error) {
    const duplicate = await env.DB.prepare('SELECT id FROM users WHERE email=? COLLATE NOCASE').bind(valid.email).first();
    if (duplicate) return json({ error: 'registration_unavailable' }, 409);
    throw error;
  }
  const session = await createSession(env.DB, id);
  return json({ ok: true, previewEmailVerificationBypassed: true }, 201, { 'Set-Cookie': sessionCookie(session.token, env) });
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
  if (!user || user.status !== 'active' || !await verifyPassword(password, user)) return json({ error: 'invalid_credentials' }, 401);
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

async function issuePasswordResetToken(db, userId) {
  const token = randomHexToken();
  const now = new Date();
  const expiresAt = new Date(now.getTime() + 30 * 60 * 1000).toISOString();
  await db.batch([
    db.prepare("UPDATE auth_action_tokens SET invalidated_at=? WHERE user_id=? AND purpose='password_reset' AND consumed_at IS NULL AND invalidated_at IS NULL").bind(now.toISOString(), userId),
    db.prepare("INSERT INTO auth_action_tokens(id,user_id,purpose,token_hash,expires_at) VALUES(?,?, 'password_reset',?,?)").bind(crypto.randomUUID(), userId, await sha256(token), expiresAt)
  ]);
  return token;
}

async function handlePasswordForgot(request, env) {
  if (!originAllowed(request, env)) return json({ error: 'origin_not_allowed' }, 403);
  if (env.APP_ENV !== 'preview' || env.PREVIEW_EMAIL_VERIFICATION_BYPASS !== 'true') return json({ error: 'password_recovery_not_configured' }, 503);
  if (!env.DB) return json({ error: 'auth_database_unavailable' }, 503);
  const data = await readJson(request);
  const email = normalizeEmail(data?.email);
  if (!email) return json({ error: 'invalid_email' }, 400);
  const ip = request.headers.get('CF-Connecting-IP') || 'unknown';
  if (!await rateLimit(env.DB, `password-reset:${email}:${ip}`, 5, 900)) return json({ error: 'too_many_attempts' }, 429);
  const user = await env.DB.prepare("SELECT id FROM users WHERE email=? COLLATE NOCASE AND status='active'").bind(email).first();
  if (!user) return json({ accepted: true });
  const previewToken = await issuePasswordResetToken(env.DB, user.id);
  return json({ accepted: true, previewToken });
}

async function handlePasswordReset(request, env) {
  if (!originAllowed(request, env)) return json({ error: 'origin_not_allowed' }, 403);
  if (env.APP_ENV !== 'preview' || env.PREVIEW_EMAIL_VERIFICATION_BYPASS !== 'true') return json({ error: 'password_recovery_not_configured' }, 503);
  if (!env.DB) return json({ error: 'auth_database_unavailable' }, 503);
  const valid = validatePasswordResetInput(await readJson(request));
  if (!valid.ok) return json({ error: valid.error }, 400);
  const tokenHash = await sha256(valid.token);
  const now = new Date().toISOString();
  const tokenRow = await env.DB.prepare("SELECT id,user_id FROM auth_action_tokens WHERE purpose='password_reset' AND token_hash=? AND consumed_at IS NULL AND invalidated_at IS NULL AND expires_at>?").bind(tokenHash, now).first();
  if (!tokenRow) return json({ error: 'invalid_reset_token' }, 400);
  const passwordHash = await hashPassword(valid.password);
  const consumed = await env.DB.prepare("UPDATE auth_action_tokens SET consumed_at=? WHERE id=? AND consumed_at IS NULL AND invalidated_at IS NULL RETURNING id,user_id").bind(now, tokenRow.id).first();
  if (!consumed) return json({ error: 'invalid_reset_token' }, 400);
  await env.DB.batch([
    env.DB.prepare('UPDATE users SET password_hash=?,updated_at=? WHERE id=?').bind(passwordHash, now, tokenRow.user_id),
    env.DB.prepare('UPDATE sessions SET revoked_at=? WHERE user_id=? AND revoked_at IS NULL').bind(now, tokenRow.user_id),
    env.DB.prepare("INSERT INTO audit_events(id,actor_user_id,action,resource_type,resource_id,outcome) VALUES(?,?,'auth.password.reset','user',?,'success')").bind(crypto.randomUUID(), tokenRow.user_id, tokenRow.user_id)
  ]);
  return json({ passwordChanged: true });
}
export function validateStoreMemberInput(data, options = {}) {
  return validateStoreMemberInputImpl(data, { ...options, normalizeEmail });
}
const handleStoreMembers = createStoreMemberHandler({ json, readJson, mutationSession, normalizeEmail });
export function validateFinancialInstrumentInput(data, type) {
  return validateFinancialInstrumentInputImpl(data, type);
}
const handleFinancialInstruments = createFinancialInstrumentHandler({ json, readJson, mutationSession, currentSession });
const handleOperations = createOperationsHandler({ json, readJson, mutationSession, currentSession });
const handlePayments = createPaymentHandler({ json, readJson, mutationSession, currentSession });
const handlePublicStorefront = createPublicStorefrontHandler({ json, readJson, normalizeEmail, originAllowed });

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    const guestPreviewResponse = await handleGuestPreview(request, env);
    if (guestPreviewResponse) return guestPreviewResponse;
    if (request.method === 'OPTIONS') return new Response(null, { status: 204, headers: { 'Allow': 'GET, POST, OPTIONS', 'Cache-Control': 'no-store' } });
    if (url.pathname === '/health' && request.method === 'GET') return json({ service: 'QABS Preview Auth API', environment: env.APP_ENV || 'preview', productionReady: false });
    if (url.pathname.startsWith('/studio/api/')) {
      const path = url.pathname.slice('/studio/api'.length);
    const publicStorefrontResponse = await handlePublicStorefront(request, env, path);
    if (publicStorefrontResponse) return publicStorefrontResponse;
      if (request.method === 'GET' && path === '/config') return json({ environment: env.APP_ENV || 'preview', registrationEnabled: env.APP_ENV === 'preview' && env.PREVIEW_EMAIL_VERIFICATION_BYPASS === 'true', emailVerificationRequired: !(env.APP_ENV === 'preview' && env.PREVIEW_EMAIL_VERIFICATION_BYPASS === 'true'), productionReady: false });
    } else if (env.ASSETS) {
      return env.ASSETS.fetch(request);
    } else {
      return json({ error: 'preview_assets_not_configured' }, 503);
    }
    const path = url.pathname.slice('/studio/api'.length);
    const operationsResponse = await handleOperations(request, env, path);
    if (operationsResponse) return operationsResponse;

    const storeCustomerMatch = path.match(/^\/stores\/([A-Za-z0-9-]+)\/customers\/([A-Za-z0-9-]+)$/);
    if (storeCustomerMatch && request.method === 'PATCH') return handleStoreCustomerUpdate(request, env, storeCustomerMatch[1], storeCustomerMatch[2]);
    const paymentWebhookMatch = path.match(/^\/payments\/webhooks\/(stripe|tap|moyasar|paypal)$/);
    if (paymentWebhookMatch && request.method === 'POST') return handlePayments(request, env, null, paymentWebhookMatch[1]);
    const paymentTransactionsMatch = path.match(/^\/stores\/([A-Za-z0-9-]+)\/payments\/transactions$/);
    if (paymentTransactionsMatch && ['GET','POST'].includes(request.method)) return handlePayments(request, env, paymentTransactionsMatch[1]);
    const financeMatch = path.match(/^\/stores\/([A-Za-z0-9-]+)\/finance\/instruments(?:\/(bank_account|visa_card|crypto_wallet))?(?:\/([A-Za-z0-9-]+))?$/);
    if (financeMatch && ['GET','POST','DELETE'].includes(request.method)) return handleFinancialInstruments(request, env, financeMatch[1], financeMatch[2] || null, financeMatch[3] || null);
    const adminStoreMembersMatch = path.match(/^\/admin\/stores\/([A-Za-z0-9-]+)\/members(?:\/([A-Za-z0-9-]+))?$/);
    if (adminStoreMembersMatch && ['GET','POST','PATCH','DELETE'].includes(request.method)) return handleStoreMembers(request, env, adminStoreMembersMatch[1], adminStoreMembersMatch[2] || null);
    const storeCustomersMatch = path.match(/^\/stores\/([A-Za-z0-9-]+)\/customers$/);
    if (storeCustomersMatch && ['GET','POST'].includes(request.method)) return handleStoreCustomers(request, env, storeCustomersMatch[1]);
    const storeOrdersMatch = path.match(/^\/stores\/([A-Za-z0-9-]+)\/orders(?:\/([A-Za-z0-9-]+))?$/);
    if (storeOrdersMatch && ['GET','POST','PATCH'].includes(request.method)) return handleStoreOrders(request, env, storeOrdersMatch[1], storeOrdersMatch[2] || null);
    const inventoryMatch = path.match(/^\/stores\/([A-Za-z0-9-]+)\/inventory$/);
    if (inventoryMatch && ['GET','POST'].includes(request.method)) return handleInventory(request, env, inventoryMatch[1]);
    const discountsMatch = path.match(/^\/stores\/([A-Za-z0-9-]+)\/discounts(?:\/([A-Za-z0-9-]+))?$/);
    if (discountsMatch && ['GET','POST','PATCH'].includes(request.method)) return handleDiscounts(request, env, discountsMatch[1], discountsMatch[2] || null);
    const shippingZonesMatch = path.match(/^\/stores\/([A-Za-z0-9-]+)\/shipping-zones(?:\/([A-Za-z0-9-]+))?$/);
    if (shippingZonesMatch && ['GET','POST','PATCH'].includes(request.method)) return handleShippingZones(request, env, shippingZonesMatch[1], shippingZonesMatch[2] || null);
    const domainsMatch = path.match(/^\/stores\/([A-Za-z0-9-]+)\/domains$/);
    if (domainsMatch && ['GET','POST'].includes(request.method)) return handleStoreDomains(request, env, domainsMatch[1]);


    const productsMatch = path.match(/^\/stores\/([A-Za-z0-9-]+)\/products$/);
    if (productsMatch && ['GET','POST'].includes(request.method)) return handleProducts(request, env, productsMatch[1]);
    const productMatch = path.match(/^\/stores\/([A-Za-z0-9-]+)\/products\/([A-Za-z0-9-]+)$/);
    if (productMatch && request.method === 'PATCH') return handleProductUpdate(request, env, productMatch[1], productMatch[2]);

    if (request.method === 'GET' && path === '/admin/store-reviews') return handleStoreReviewQueue(request, env);
    const storeReviewMatch = path.match(/^\/admin\/store-drafts\/([A-Za-z0-9-]+)\/review$/);
    if (storeReviewMatch && request.method === 'POST') return handleStoreReview(request, env, storeReviewMatch[1]);
    if (request.method === 'GET' && path === '/store-drafts') return handleListStoreDrafts(request, env);
    if (request.method === 'POST' && path === '/store-drafts') return handleCreateStoreDraft(request, env);
    const storeDraftMatch = path.match(/^\/store-drafts\/([A-Za-z0-9-]+)$/);
    if (storeDraftMatch && request.method === 'PATCH') return handleUpdateStoreDraft(request, env, storeDraftMatch[1]);
    const submitStoreMatch = path.match(/^\/store-drafts\/([A-Za-z0-9-]+)\/submit$/);
    if (submitStoreMatch && request.method === 'POST') return handleSubmitStoreDraft(request, env, submitStoreMatch[1]);
    if (request.method === 'POST' && path === '/auth/register') return handleRegister(request, env);
    if (request.method === 'POST' && path === '/auth/login') return handleLogin(request, env);
    if (request.method === 'GET' && path === '/me') return handleMe(request, env);
    if (request.method === 'POST' && path === '/auth/logout') return handleLogout(request, env);
    if (request.method === 'POST' && path === '/auth/password/forgot') return handlePasswordForgot(request, env);
    if (request.method === 'POST' && path === '/auth/password/reset') return handlePasswordReset(request, env);
    return json({ error: 'not_found' }, 404);
  }
};
