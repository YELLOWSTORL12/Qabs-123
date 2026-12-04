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
  if (!await productStoreAccess(env.DB, user.id, storeId)) return json({ error: 'store_not_found' }, 404);
  if (request.method === 'GET') {
    const result = await env.DB.prepare('SELECT id,store_id,title,description,sku,barcode,category,product_type,cost_cents,warehouse,price_cents,stock,currency,status,revision,created_at,updated_at FROM store_products WHERE store_id=? AND owner_user_id=? ORDER BY updated_at DESC LIMIT 100').bind(storeId, user.id).all();
    return json({ products: result.results || [] });
  }
  if (request.method === 'POST') {
    const auth = await mutationSession(request, env);
    if (auth.error) return auth.error;
    const valid = validateProductInput(await readJson(request));
    if (!valid.ok) return json({ error: valid.error }, 400);
    const { title, description, sku, barcode, category, productType, costCents, warehouse, priceCents, stock, status } = valid.values;
    const id = crypto.randomUUID(), now = new Date().toISOString();
    await env.DB.prepare('INSERT INTO store_products(id,store_id,owner_user_id,title,description,sku,barcode,category,product_type,cost_cents,warehouse,price_cents,stock,status,created_at,updated_at) VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?,?,?,?)').bind(id, storeId, auth.row.id, title, description || '', sku || null, barcode || null, category || null, productType || 'physical', costCents ?? null, warehouse || null, priceCents, stock, status || 'draft', now, now).run();
    await env.DB.prepare("INSERT INTO audit_events(id,actor_user_id,action,resource_type,resource_id,outcome) VALUES(?,?,'product.create','product',?,'success')").bind(crypto.randomUUID(), auth.row.id, id).run();
    const product = await env.DB.prepare('SELECT id,store_id,title,description,sku,barcode,category,product_type,cost_cents,warehouse,price_cents,stock,currency,status,revision,created_at,updated_at FROM store_products WHERE id=? AND owner_user_id=?').bind(id, auth.row.id).first();
    return json({ product }, 201);
  }
  return json({ error: 'method_not_allowed' }, 405, { Allow: 'GET, POST' });
}
async function handleProductUpdate(request, env, storeId, productId) {
  const auth = await mutationSession(request, env);
  if (auth.error) return auth.error;
  await ensureProductSchema(env.DB);
  if (!await productStoreAccess(env.DB, auth.row.id, storeId)) return json({ error: 'store_not_found' }, 404);
  const valid = validateProductInput(await readJson(request), { partial: true });
  if (!valid.ok) return json({ error: valid.error }, 400);
  const data = valid.values, revision = Number(request.headers.get('If-Match'));
  if (!Number.isSafeInteger(revision) || revision < 1) return json({ error: 'product_revision_required' }, 428);
  const existing = await env.DB.prepare('SELECT id FROM store_products WHERE id=? AND store_id=? AND owner_user_id=?').bind(productId, storeId, auth.row.id).first();
  if (!existing) return json({ error: 'product_not_found' }, 404);
  const now = new Date().toISOString();
  const updated = await env.DB.prepare(`UPDATE store_products SET
    title=COALESCE(?,title), description=COALESCE(?,description), sku=COALESCE(?,sku), barcode=COALESCE(?,barcode), category=COALESCE(?,category), product_type=COALESCE(?,product_type), cost_cents=COALESCE(?,cost_cents), warehouse=COALESCE(?,warehouse), price_cents=COALESCE(?,price_cents),
    stock=COALESCE(?,stock), status=COALESCE(?,status), revision=revision+1, updated_at=?
    WHERE id=? AND store_id=? AND owner_user_id=? AND revision=?
    RETURNING id,store_id,title,description,sku,barcode,category,product_type,cost_cents,warehouse,price_cents,stock,currency,status,revision,created_at,updated_at`
  ).bind(data.title ?? null, data.description ?? null, data.sku ?? null, data.barcode ?? null, data.category ?? null, data.productType ?? null, data.costCents ?? null, data.warehouse ?? null, data.priceCents ?? null, data.stock ?? null, data.status ?? null, now, productId, storeId, auth.row.id, revision).first();
  if (!updated) return json({ error: 'product_revision_conflict' }, 409);
  await env.DB.prepare("INSERT INTO audit_events(id,actor_user_id,action,resource_type,resource_id,outcome) VALUES(?,?,'product.update','product',?,'success')").bind(crypto.randomUUID(), auth.row.id, productId).run();
  return json({ product: updated });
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
  const passwordSalt = crypto.getRandomValues(new Uint8Array(16));
  const passwordSaltHex = Array.from(passwordSalt, byte => byte.toString(16).padStart(2, '0')).join('');
  const passwordHash = await hashPassword(valid.password, passwordSalt);
  const now = new Date().toISOString();
  try {
    await env.DB.batch([
      env.DB.prepare("INSERT INTO users(id,email,password_hash,salt,iterations,display_name,business_name,business_type,status,email_verified_at,created_at,updated_at) VALUES(?,?,?,?,?,?,?,?, 'active',NULL,?,?)").bind(id, valid.email, passwordHash, passwordSaltHex, PASSWORD_ITERATIONS, valid.displayName, valid.businessName, valid.businessType, now, now),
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
  const user = await env.DB.prepare("SELECT id,password_hash,salt,iterations,status FROM users WHERE email=? COLLATE NOCASE").bind(email).first();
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
export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    if (request.method === 'OPTIONS') return new Response(null, { status: 204, headers: { 'Allow': 'GET, POST, OPTIONS', 'Cache-Control': 'no-store' } });
    if (url.pathname === '/health' && request.method === 'GET') return json({ service: 'QABS Preview Auth API', environment: env.APP_ENV || 'preview', productionReady: false });
    if (url.pathname.startsWith('/studio/api/')) {
      const path = url.pathname.slice('/studio/api'.length);
      if (request.method === 'GET' && path === '/config') return json({ environment: env.APP_ENV || 'preview', registrationEnabled: env.APP_ENV === 'preview' && env.PREVIEW_EMAIL_VERIFICATION_BYPASS === 'true', emailVerificationRequired: !(env.APP_ENV === 'preview' && env.PREVIEW_EMAIL_VERIFICATION_BYPASS === 'true'), productionReady: false });
    } else if (env.ASSETS) {
      return env.ASSETS.fetch(request);
    } else {
      return json({ error: 'preview_assets_not_configured' }, 503);
    }
    const path = url.pathname.slice('/studio/api'.length);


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
    if (request.method === 'POST' && path === '/auth/password/forgot') return json({ error: 'password_recovery_not_configured' }, 503);
    if (request.method === 'POST' && path === '/auth/password/reset') return json({ error: 'password_recovery_not_configured' }, 503);
    return json({ error: 'not_found' }, 404);
  }
};
