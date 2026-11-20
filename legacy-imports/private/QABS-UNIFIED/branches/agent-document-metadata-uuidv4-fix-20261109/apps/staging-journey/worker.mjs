import {
  canManageTenant,
  requireTenantMembership,
} from '../../packages/permissions/index.mjs';
import { SESSION_TTL_SECONDS, expiredSessionCookie, sessionCookie, sessionTokenFromRequest } from '../../packages/session-contract/index.mjs';
import { serviceRequestRoute } from '../../services/service-requests/route.mjs';
import { bankingRoute } from './banking.mjs';

const PASSWORD_ITERATIONS = 100_000;

export function json(body, status = 200, extra = {}) {
  return new Response(JSON.stringify(body), {
    status,
    headers: {
      'content-type': 'application/json; charset=utf-8',
      'cache-control': 'no-store',
      'x-content-type-options': 'nosniff',
      'referrer-policy': 'no-referrer',
      'content-security-policy': "default-src 'none'; frame-ancestors 'none'",
      ...extra,
    },
  });
}

export function validateEmail(value) {
  return typeof value === 'string' && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value.trim());
}

export function validatePassword(value) {
  return typeof value === 'string' && value.length >= 12 && value.length <= 256;
}

export function normalizeOrderItems(value) {
  if (!Array.isArray(value) || value.length === 0 || value.length > 100) return null;
  const items = value.map((item) => ({
    productId: typeof item?.productId === 'string' ? item.productId.trim() : '',
    quantity: Number.isInteger(item?.quantity) ? item.quantity : 0,
  }));
  if (items.some((item) => !item.productId || item.quantity < 1 || item.quantity > 1000)) return null;
  return items;
}

export function normalizeOrderStatus(value) {
  return ['pending', 'cancelled'].includes(value) ? value : null;
}

export function normalizeCartQuantity(value) {
  const quantity = Number(value);
  return Number.isInteger(quantity) && quantity >= 1 && quantity <= 1000 ? quantity : null;
}

function bytesToBase64(bytes) {
  let binary = '';
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return btoa(binary);
}

function base64ToBytes(value) {
  return Uint8Array.from(atob(value), (char) => char.charCodeAt(0));
}

async function digestHex(value) {
  const digest = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(value));
  return [...new Uint8Array(digest)].map((byte) => byte.toString(16).padStart(2, '0')).join('');
}

async function derivePasswordHash(password, salt) {
  const key = await crypto.subtle.importKey('raw', new TextEncoder().encode(password), 'PBKDF2', false, ['deriveBits']);
  const bits = await crypto.subtle.deriveBits(
    { name: 'PBKDF2', salt: base64ToBytes(salt), iterations: PASSWORD_ITERATIONS, hash: 'SHA-256' },
    key,
    256,
  );
  return bytesToBase64(new Uint8Array(bits));
}

async function verifyPassword(password, salt, expectedHash) {
  const actual = await derivePasswordHash(password, salt);
  if (actual.length !== expectedHash.length) return false;
  let mismatch = 0;
  for (let index = 0; index < actual.length; index += 1) mismatch |= actual.charCodeAt(index) ^ expectedHash.charCodeAt(index);
  return mismatch === 0;
}

async function readBody(request) {
  try {
    const body = await request.json();
    return body && typeof body === 'object' ? body : null;
  } catch {
    return null;
  }
}

export function isSameOrigin(request, env) {
  const origin = request.headers.get('origin');
  if (!origin) return false;
  try {
    const expected = env?.APP_ORIGIN || new URL(request.url).origin;
    return new URL(origin).origin === new URL(expected).origin;
  } catch {
    return false;
  }
}

function requireSameOrigin(request, env) {
  return ['POST', 'PATCH', 'DELETE'].includes(request.method) && !isSameOrigin(request, env)
    ? json({ error: 'CSRF_BLOCKED' }, 403)
    : null;
}

async function loadPrincipal(request, env) {
  const token = sessionTokenFromRequest(request);
  if (!token) return null;
  const tokenHash = await digestHex(token);
  const session = await env.DB.prepare(
    'SELECT user_id, expires_at FROM sessions WHERE token_hash = ? AND expires_at > ? LIMIT 1',
  ).bind(tokenHash, new Date().toISOString()).first();
  if (!session) return null;
  const user = await env.DB.prepare('SELECT id, email FROM users WHERE id = ? LIMIT 1').bind(session.user_id).first();
  if (!user) return null;
  const memberships = await env.DB.prepare(
    'SELECT tenant_id AS tenantId, role FROM memberships WHERE user_id = ?',
  ).bind(user.id).all();
  return { id: user.id, email: user.email, memberships: memberships.results || [] };
}

function requireDb(env) {
  if (!env?.DB) throw new Error('DB binding is required');
  return env.DB;
}

async function register(request, env) {
  const csrf = requireSameOrigin(request, env);
  if (csrf) return csrf;
  const body = await readBody(request);
  const email = typeof body?.email === 'string' ? body.email.trim().toLowerCase() : '';
  const password = body?.password;
  const tenantName = typeof body?.tenantName === 'string' ? body.tenantName.trim() : '';
  const storeName = typeof body?.storeName === 'string' ? body.storeName.trim() : '';
  if (!validateEmail(email) || !validatePassword(password) || !tenantName || !storeName) return json({ error: 'INVALID_REGISTRATION' }, 400);
  const db = requireDb(env);
  const existing = await db.prepare('SELECT id FROM users WHERE email = ? LIMIT 1').bind(email).first();
  if (existing) return json({ error: 'EMAIL_EXISTS' }, 409);
  const userId = requestId();
  const tenantId = requestId();
  const storeId = requestId();
  const sessionToken = `${requestId()}${requestId()}`;
  const salt = bytesToBase64(crypto.getRandomValues(new Uint8Array(16)));
  const passwordHash = await derivePasswordHash(password, salt);
  const tokenHash = await digestHex(sessionToken);
  const now = new Date();
  const expires = new Date(now.getTime() + SESSION_TTL_SECONDS * 1000).toISOString();
  await db.batch([
    db.prepare('INSERT INTO users (id, email, password_hash, password_salt, email_verified_at) VALUES (?, ?, ?, ?, NULL)').bind(userId, email, passwordHash, salt),
    db.prepare('INSERT INTO tenants (id, name, status) VALUES (?, ?, ?)').bind(tenantId, tenantName, 'pending'),
    db.prepare('INSERT INTO memberships (user_id, tenant_id, role) VALUES (?, ?, ?)').bind(userId, tenantId, 'owner'),
    db.prepare('INSERT INTO stores (id, tenant_id, name, status) VALUES (?, ?, ?, ?)').bind(storeId, tenantId, storeName, 'draft'),
    db.prepare('INSERT INTO sessions (token_hash, user_id, expires_at) VALUES (?, ?, ?)').bind(tokenHash, userId, expires),
  ]);
  return json({ user: { id: userId, email }, tenant: { id: tenantId, name: tenantName, status: 'pending' }, store: { id: storeId, name: storeName, status: 'draft' } }, 201, { 'set-cookie': sessionCookie(sessionToken) });
}

async function login(request, env) {
  const csrf = requireSameOrigin(request, env);
  if (csrf) return csrf;
  const body = await readBody(request);
  const email = typeof body?.email === 'string' ? body.email.trim().toLowerCase() : '';
  const password = body?.password;
  if (!validateEmail(email) || !validatePassword(password)) return json({ error: 'INVALID_CREDENTIALS' }, 401);
  const db = requireDb(env);
  const user = await db.prepare('SELECT id, email, password_hash, password_salt FROM users WHERE email = ? LIMIT 1').bind(email).first();
  if (!user || !(await verifyPassword(password, user.password_salt, user.password_hash))) return json({ error: 'INVALID_CREDENTIALS' }, 401);
  const token = `${requestId()}${requestId()}`;
  const tokenHash = await digestHex(token);
  const expires = new Date(Date.now() + SESSION_TTL_SECONDS * 1000).toISOString();
  await db.prepare('INSERT INTO sessions (token_hash, user_id, expires_at) VALUES (?, ?, ?)').bind(tokenHash, user.id, expires).run();
  return json({ user: { id: user.id, email: user.email } }, 200, { 'set-cookie': sessionCookie(token) });
}

async function logout(request, env) {
  const csrf = requireSameOrigin(request, env);
  if (csrf) return csrf;
  const token = sessionTokenFromRequest(request);
  if (token) await requireDb(env).prepare('DELETE FROM sessions WHERE token_hash = ?').bind(await digestHex(token)).run();
  return json({ ok: true }, 200, { 'set-cookie': expiredSessionCookie() });
}

async function me(request, env) {
  const principal = await loadPrincipal(request, env);
  if (!principal) return json({ error: 'UNAUTHENTICATED' }, 401);
  return json({ user: { id: principal.id, email: principal.email }, memberships: principal.memberships });
}

async function workspace(request, env) {
  const principal = await loadPrincipal(request, env);
  if (!principal) return json({ error: 'UNAUTHENTICATED' }, 401);
  const membership = principal.memberships[0];
  if (!membership) return json({ user: { id: principal.id, email: principal.email }, tenants: [] });
  const [tenant, stores, orders] = await Promise.all([
    env.DB.prepare('SELECT id, name, status FROM tenants WHERE id = ? LIMIT 1').bind(membership.tenantId).first(),
    env.DB.prepare('SELECT id, name, status FROM stores WHERE tenant_id = ? ORDER BY created_at DESC').bind(membership.tenantId).all(),
    env.DB.prepare('SELECT id, store_id AS storeId, status, created_at AS createdAt FROM orders WHERE tenant_id = ? ORDER BY created_at DESC LIMIT 50').bind(membership.tenantId).all(),
  ]);
  return json({ user: { id: principal.id, email: principal.email }, membership, tenant, stores: stores.results || [], orders: orders.results || [] });
}

async function createStore(request, env) {
  const principal = await loadPrincipal(request, env);
  if (!principal) return json({ error: 'UNAUTHENTICATED' }, 401);
  const body = await readBody(request);
  const tenantId = typeof body?.tenantId === 'string' ? body.tenantId : '';
  const name = typeof body?.name === 'string' ? body.name.trim() : '';
  if (!tenantId || !name) return json({ error: 'INVALID_STORE' }, 400);
  if (!canManageTenant(principal, tenantId)) return json({ error: 'FORBIDDEN' }, 403);
  const id = requestId();
  await requireDb(env).prepare('INSERT INTO stores (id, tenant_id, name, status) VALUES (?, ?, ?, ?)').bind(id, tenantId, name, 'draft').run();
  return json({ store: { id, tenantId, name, status: 'draft' } }, 201);
}

async function listCustomers(request, env) {
  const principal = await loadPrincipal(request, env);
  if (!principal) return json({ error: 'UNAUTHENTICATED' }, 401);
  const tenantId = new URL(request.url).searchParams.get('tenantId') || principal.memberships?.[0]?.tenantId;
  if (!tenantId || !principal.memberships?.some((item) => item.tenantId === tenantId)) return json({ error: 'FORBIDDEN' }, 403);
  const rows = await env.DB.prepare('SELECT id, tenant_id AS tenantId, name, email, phone, status, created_at AS createdAt FROM customers WHERE tenant_id = ? ORDER BY created_at DESC').bind(tenantId).all();
  return json({ customers: rows.results || [] });
}

async function createCustomer(request, env) {
  const principal = await loadPrincipal(request, env);
  if (!principal) return json({ error: 'UNAUTHENTICATED' }, 401);
  const body = await readBody(request);
  const tenantId = typeof body?.tenantId === 'string' ? body.tenantId : '';
  const name = typeof body?.name === 'string' ? body.name.trim() : '';
  const email = typeof body?.email === 'string' ? body.email.trim().toLowerCase() : '';
  const phone = body?.phone == null || body.phone === '' ? null : String(body.phone).trim();
  if (!canManageTenant(principal, tenantId)) return json({ error: 'FORBIDDEN' }, 403);
  if (!name || name.length > 160 || !validateEmail(email) || (phone && phone.length > 40)) return json({ error: 'INVALID_CUSTOMER' }, 400);
  const id = requestId();
  try {
    await env.DB.prepare('INSERT INTO customers (id, tenant_id, name, email, phone, status) VALUES (?, ?, ?, ?, ?, ?)').bind(id, tenantId, name, email, phone, 'active').run();
  } catch (error) {
    if (String(error?.message || '').includes('UNIQUE')) return json({ error: 'CUSTOMER_EMAIL_EXISTS' }, 409);
    throw error;
  }
  return json({ customer: { id, tenantId, name, email, phone, status: 'active' } }, 201);
}

async function listOrders(request, env) {
  const principal = await loadPrincipal(request, env);
  if (!principal) return json({ error: 'UNAUTHENTICATED' }, 401);
  const tenantId = new URL(request.url).searchParams.get('tenantId') || principal.memberships?.[0]?.tenantId;
  if (!tenantId || !principal.memberships?.some((item) => item.tenantId === tenantId)) return json({ error: 'FORBIDDEN' }, 403);
  const rows = await env.DB.prepare('SELECT id, tenant_id AS tenantId, store_id AS storeId, customer_id AS customerId, status, items_json AS itemsJson, created_at AS createdAt FROM orders WHERE tenant_id = ? ORDER BY created_at DESC LIMIT 100').bind(tenantId).all();
  return json({ orders: rows.results || [] });
}

async function listProducts(request, env) {
  const principal = await loadPrincipal(request, env);
  if (!principal) return json({ error: 'UNAUTHENTICATED' }, 401);
  const storeId = new URL(request.url).searchParams.get('storeId');
  const store = await env.DB.prepare('SELECT id, tenant_id FROM stores WHERE id = ? LIMIT 1').bind(storeId).first();
  if (!store || !principal.memberships?.some((item) => item.tenantId === store.tenant_id)) return json({ error: 'NOT_FOUND' }, 404);
  const rows = await env.DB.prepare('SELECT id, store_id AS storeId, title, sku, price_cents AS priceCents, stock, status, created_at AS createdAt FROM products WHERE store_id = ? ORDER BY created_at DESC').bind(storeId).all();
  return json({ products: rows.results || [] });
}

async function createProduct(request, env) {
  const principal = await loadPrincipal(request, env);
  if (!principal) return json({ error: 'UNAUTHENTICATED' }, 401);
  const body = await readBody(request);
  const storeId = typeof body?.storeId === 'string' ? body.storeId : '';
  const title = typeof body?.title === 'string' ? body.title.trim() : '';
  const sku = typeof body?.sku === 'string' ? body.sku.trim() : '';
  const priceCents = body?.priceCents;
  const stock = body?.stock;
  const store = await env.DB.prepare('SELECT id, tenant_id FROM stores WHERE id = ? LIMIT 1').bind(storeId).first();
  if (!store || !canManageTenant(principal, store.tenant_id)) return json({ error: 'FORBIDDEN' }, 403);
  if (!title || title.length > 160 || !sku || sku.length > 80 || !Number.isSafeInteger(priceCents) || priceCents < 1 || priceCents > 100000000 || !Number.isSafeInteger(stock) || stock < 0 || stock > 100000000) return json({ error: 'INVALID_PRODUCT' }, 400);
  const id = requestId();
  await env.DB.prepare('INSERT INTO products (id, store_id, tenant_id, title, sku, price_cents, stock, status) VALUES (?, ?, ?, ?, ?, ?, ?, ?)').bind(id, storeId, store.tenant_id, title, sku, priceCents, stock, 'draft').run();
  return json({ product: { id, storeId, tenantId: store.tenant_id, title, sku, priceCents, stock, status: 'draft' } }, 201);
}

async function listStores(request, env) {
  const principal = await loadPrincipal(request, env);
  if (!principal) return json({ error: 'UNAUTHENTICATED' }, 401);
  const tenantId = new URL(request.url).searchParams.get('tenantId') || principal.memberships?.[0]?.tenantId;
  if (!tenantId || !principal.memberships?.some((item) => item.tenantId === tenantId)) return json({ error: 'FORBIDDEN' }, 403);
  const rows = await env.DB.prepare('SELECT id, tenant_id AS tenantId, name, status, created_at AS createdAt FROM stores WHERE tenant_id = ? ORDER BY created_at DESC').bind(tenantId).all();
  return json({ stores: rows.results || [] });
}

async function updateStore(request, env) {
  const principal = await loadPrincipal(request, env);
  if (!principal) return json({ error: 'UNAUTHENTICATED' }, 401);
  const id = new URL(request.url).pathname.split('/').filter(Boolean).pop();
  const body = await readBody(request);
  const store = await env.DB.prepare('SELECT id, tenant_id FROM stores WHERE id = ? LIMIT 1').bind(id).first();
  if (!store || !canManageTenant(principal, store.tenant_id)) return json({ error: 'NOT_FOUND' }, 404);
  const name = body?.name;
  const status = body?.status;
  if (name !== undefined && (typeof name !== 'string' || !name.trim() || name.trim().length > 120)) return json({ error: 'INVALID_STORE_NAME' }, 400);
  if (status !== undefined && !['draft', 'pending_review'].includes(status)) return json({ error: 'INVALID_STORE_STATUS' }, 400);
  await env.DB.prepare('UPDATE stores SET name = COALESCE(?, name), status = COALESCE(?, status) WHERE id = ?').bind(name === undefined ? null : name.trim(), status === undefined ? null : status, id).run();
  const updated = await env.DB.prepare('SELECT id, tenant_id AS tenantId, name, status, created_at AS createdAt FROM stores WHERE id = ?').bind(id).first();
  return json({ store: updated });
}


async function loadCartStore(principal, env, storeId) {
  const store = await env.DB.prepare('SELECT id, tenant_id FROM stores WHERE id = ? LIMIT 1').bind(storeId).first();
  if (!store || !canManageTenant(principal, store.tenant_id)) return null;
  return store;
}

async function listCart(request, env) {
  const principal = await loadPrincipal(request, env);
  if (!principal) return json({ error: 'UNAUTHENTICATED' }, 401);
  const storeId = new URL(request.url).searchParams.get('storeId') || '';
  if (!storeId) return json({ error: 'STORE_REQUIRED' }, 400);
  const store = await loadCartStore(principal, env, storeId);
  if (!store) return json({ error: 'NOT_FOUND' }, 404);
  const rows = await env.DB.prepare(`SELECT c.id, c.tenant_id AS tenantId, c.store_id AS storeId,
    c.product_id AS productId, c.quantity, c.created_at AS createdAt, c.updated_at AS updatedAt,
    p.title, p.sku, p.price_cents AS priceCents, p.stock, p.status AS productStatus
    FROM cart_items c JOIN products p ON p.id = c.product_id
    WHERE c.store_id = ? AND c.tenant_id = ? ORDER BY c.created_at DESC`).bind(storeId, store.tenant_id).all();
  return json({ cart: rows.results || [] });
}

async function addCartItem(request, env) {
  const principal = await loadPrincipal(request, env);
  if (!principal) return json({ error: 'UNAUTHENTICATED' }, 401);
  const body = await readBody(request);
  const storeId = typeof body?.storeId === 'string' ? body.storeId : '';
  const productId = typeof body?.productId === 'string' ? body.productId : '';
  const quantity = normalizeCartQuantity(body?.quantity);
  if (!storeId || !productId || quantity === null) return json({ error: 'INVALID_CART_ITEM' }, 400);
  const store = await loadCartStore(principal, env, storeId);
  if (!store) return json({ error: 'NOT_FOUND' }, 404);
  const product = await env.DB.prepare('SELECT id, title, sku, price_cents AS priceCents, stock, status FROM products WHERE id = ? AND store_id = ? AND tenant_id = ? LIMIT 1').bind(productId, storeId, store.tenant_id).first();
  if (!product || product.status === 'archived') return json({ error: 'PRODUCT_NOT_FOUND' }, 404);
  const existing = await env.DB.prepare('SELECT id, quantity FROM cart_items WHERE store_id = ? AND product_id = ? LIMIT 1').bind(storeId, productId).first();
  const nextQuantity = Number(existing?.quantity || 0) + quantity;
  if (nextQuantity > Number(product.stock)) return json({ error: 'INSUFFICIENT_STOCK' }, 409);
  const now = new Date().toISOString();
  if (existing) {
    await env.DB.prepare('UPDATE cart_items SET quantity = ?, updated_at = ? WHERE id = ?').bind(nextQuantity, now, existing.id).run();
  } else {
    await env.DB.prepare('INSERT INTO cart_items (id, tenant_id, store_id, product_id, quantity, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?)').bind(requestId(), store.tenant_id, storeId, productId, quantity, now, now).run();
  }
  const item = await env.DB.prepare(`SELECT c.id, c.tenant_id AS tenantId, c.store_id AS storeId,
    c.product_id AS productId, c.quantity, p.title, p.sku, p.price_cents AS priceCents,
    p.stock, p.status AS productStatus FROM cart_items c JOIN products p ON p.id = c.product_id
    WHERE c.store_id = ? AND c.product_id = ? LIMIT 1`).bind(storeId, productId).first();
  return json({ item }, existing ? 200 : 201);
}

async function updateCartItem(request, env) {
  const principal = await loadPrincipal(request, env);
  if (!principal) return json({ error: 'UNAUTHENTICATED' }, 401);
  const id = new URL(request.url).pathname.split('/').filter(Boolean).pop();
  const body = await readBody(request);
  const quantity = normalizeCartQuantity(body?.quantity);
  if (quantity === null) return json({ error: 'INVALID_CART_QUANTITY' }, 400);
  const item = await env.DB.prepare(`SELECT c.id, c.tenant_id AS tenantId, p.stock, p.status AS productStatus
    FROM cart_items c JOIN products p ON p.id = c.product_id WHERE c.id = ? LIMIT 1`).bind(id).first();
  if (!item || !canManageTenant(principal, item.tenantId)) return json({ error: 'NOT_FOUND' }, 404);
  if (item.productStatus === 'archived') return json({ error: 'PRODUCT_NOT_FOUND' }, 404);
  if (quantity > Number(item.stock)) return json({ error: 'INSUFFICIENT_STOCK' }, 409);
  await env.DB.prepare('UPDATE cart_items SET quantity = ?, updated_at = ? WHERE id = ?').bind(quantity, new Date().toISOString(), id).run();
  return json({ ok: true, quantity });
}

async function deleteCartItem(request, env) {
  const principal = await loadPrincipal(request, env);
  if (!principal) return json({ error: 'UNAUTHENTICATED' }, 401);
  const id = new URL(request.url).pathname.split('/').filter(Boolean).pop();
  const item = await env.DB.prepare('SELECT id, tenant_id FROM cart_items WHERE id = ? LIMIT 1').bind(id).first();
  if (!item || !canManageTenant(principal, item.tenant_id)) return json({ error: 'NOT_FOUND' }, 404);
  await env.DB.prepare('DELETE FROM cart_items WHERE id = ?').bind(id).run();
  return json({ ok: true });
}

async function updateOrder(request, env) {
  const principal = await loadPrincipal(request, env);
  if (!principal) return json({ error: 'UNAUTHENTICATED' }, 401);
  const id = new URL(request.url).pathname.split('/').filter(Boolean).pop();
  const body = await readBody(request);
  const status = normalizeOrderStatus(body?.status);
  if (!status) return json({ error: 'INVALID_ORDER_STATUS' }, 400);
  const order = await env.DB.prepare('SELECT id, tenant_id, status FROM orders WHERE id = ? LIMIT 1').bind(id).first();
  if (!order || !canManageTenant(principal, order.tenant_id)) return json({ error: 'NOT_FOUND' }, 404);
  if (order.status === 'paid') return json({ error: 'PAYMENT_REQUIRED' }, 409);
  if (order.status === 'cancelled') return json({ error: 'ORDER_CLOSED' }, 409);
  if (status === 'pending' && order.status !== 'draft') return json({ error: 'INVALID_ORDER_TRANSITION' }, 409);
  if (status === 'cancelled' && !['draft', 'pending'].includes(order.status)) return json({ error: 'INVALID_ORDER_TRANSITION' }, 409);
  await env.DB.prepare('UPDATE orders SET status = ? WHERE id = ?').bind(status, id).run();
  const updated = await env.DB.prepare('SELECT id, tenant_id AS tenantId, store_id AS storeId, customer_id AS customerId, status, items_json AS itemsJson, created_at AS createdAt FROM orders WHERE id = ? LIMIT 1').bind(id).first();
  return json({ order: updated });
}

async function createOrder(request, env) {
  const principal = await loadPrincipal(request, env);
  if (!principal) return json({ error: 'UNAUTHENTICATED' }, 401);
  const body = await readBody(request);
  const tenantId = typeof body?.tenantId === 'string' ? body.tenantId : '';
  const storeId = typeof body?.storeId === 'string' ? body.storeId : '';
  const customerId = body?.customerId == null || body.customerId === '' ? null : String(body.customerId);
  const items = normalizeOrderItems(body?.items);
  if (!tenantId || !storeId || !items) return json({ error: 'INVALID_ORDER' }, 400);
  if (new Set(items.map((item) => item.productId)).size !== items.length) return json({ error: 'DUPLICATE_ORDER_PRODUCT' }, 400);
  try {
    requireTenantMembership(principal, tenantId);
  } catch {
    return json({ error: 'FORBIDDEN' }, 403);
  }
  const store = await env.DB.prepare('SELECT id, tenant_id FROM stores WHERE id = ? AND tenant_id = ? LIMIT 1').bind(storeId, tenantId).first();
  if (!store) return json({ error: 'STORE_NOT_FOUND' }, 404);
  const productIds = items.map((item) => item.productId);
  const placeholders = productIds.map(() => '?').join(', ');
  const products = await env.DB.prepare(`SELECT id, stock, status FROM products WHERE store_id = ? AND tenant_id = ? AND id IN (${placeholders})`).bind(storeId, tenantId, ...productIds).all();
  const productMap = new Map((products.results || []).map((product) => [product.id, product]));
  for (const item of items) {
    const product = productMap.get(item.productId);
    if (!product || product.status === 'archived') return json({ error: 'PRODUCT_NOT_FOUND' }, 404);
    if (item.quantity > Number(product.stock)) return json({ error: 'INSUFFICIENT_STOCK' }, 409);
  }
  if (customerId) {
    const customer = await env.DB.prepare('SELECT id FROM customers WHERE id = ? AND tenant_id = ? AND status = ? LIMIT 1').bind(customerId, tenantId, 'active').first();
    if (!customer) return json({ error: 'CUSTOMER_NOT_FOUND' }, 404);
  }
  const id = requestId();
  await env.DB.prepare('INSERT INTO orders (id, tenant_id, store_id, customer_id, status, items_json) VALUES (?, ?, ?, ?, ?, ?)').bind(id, tenantId, storeId, customerId, 'draft', JSON.stringify(items)).run();
  return json({ order: { id, tenantId, storeId, customerId, status: 'draft', items } }, 201);
}

export async function handleRequest(request, env, { audit, loadPrincipal: loadPrincipalOverride } = {}) {
  try {
    const url = new URL(request.url);
    const csrf = requireSameOrigin(request, env);
    if (csrf) return csrf;
    const principalLoader = loadPrincipalOverride || loadPrincipal;
    const serviceRequests = await serviceRequestRoute(request, env, { json, loadPrincipal: principalLoader, audit });
    if (serviceRequests) return serviceRequests;
    const banking = await bankingRoute(request, env, { json, loadPrincipal: principalLoader });
    if (banking) return banking;
    if (request.method === 'GET' && url.pathname === '/healthz') return json({ ok: true, service: 'qabs-staging-customer-journey' });
    if (request.method === 'POST' && url.pathname === '/api/auth/register') return register(request, env);
    if (request.method === 'POST' && url.pathname === '/api/auth/login') return login(request, env);
    if (request.method === 'POST' && url.pathname === '/api/auth/logout') return logout(request, env);
    if (request.method === 'GET' && url.pathname === '/api/me') return me(request, env);
    if (request.method === 'GET' && url.pathname === '/api/workspace') return workspace(request, env);
    if (request.method === 'GET' && url.pathname === '/api/customers') return listCustomers(request, env);
    if (request.method === 'POST' && url.pathname === '/api/customers') return createCustomer(request, env);
    if (request.method === 'GET' && url.pathname === '/api/orders') return listOrders(request, env);
    if (request.method === 'GET' && url.pathname === '/api/cart') return listCart(request, env);
    if (request.method === 'POST' && url.pathname === '/api/cart/items') return addCartItem(request, env);
    if (request.method === 'PATCH' && url.pathname.startsWith('/api/cart/items/')) return updateCartItem(request, env);
    if (request.method === 'DELETE' && url.pathname.startsWith('/api/cart/items/')) return deleteCartItem(request, env);
    if (request.method === 'GET' && url.pathname === '/api/products') return listProducts(request, env);
    if (request.method === 'POST' && url.pathname === '/api/products') return createProduct(request, env);
    if (request.method === 'GET' && url.pathname === '/api/stores') return listStores(request, env);
    if (request.method === 'POST' && url.pathname === '/api/stores') return createStore(request, env);
    if (request.method === 'PATCH' && url.pathname.startsWith('/api/stores/')) return updateStore(request, env);
    if (request.method === 'PATCH' && url.pathname.startsWith('/api/orders/')) return updateOrder(request, env);
    if (request.method === 'POST' && url.pathname === '/api/orders') return createOrder(request, env);
    return json({ error: 'NOT_FOUND' }, 404);
  } catch (error) {
    console.error('staging-journey-error', error?.message || error);
    return json({ error: 'INTERNAL_ERROR' }, 500);
  }
}

export default { fetch: handleRequest };

