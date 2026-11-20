import {
  canManageTenant,
  requireTenantMembership,
} from '../../packages/permissions/index.mjs';

const SESSION_TTL_SECONDS = 60 * 60 * 8;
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

function parseCookies(request) {
  const raw = request.headers.get('cookie') || '';
  return Object.fromEntries(raw.split(';').map((part) => part.trim().split('=')).filter(([key, value]) => key && value));
}

function sessionCookie(token) {
  return `qabs_session=${token}; Max-Age=${SESSION_TTL_SECONDS}; Path=/; HttpOnly; Secure; SameSite=Lax`;
}

function expiredSessionCookie() {
  return 'qabs_session=; Max-Age=0; Path=/; HttpOnly; Secure; SameSite=Lax';
}

function requestId() {
  return crypto.randomUUID();
}

async function readBody(request) {
  try {
    const body = await request.json();
    return body && typeof body === 'object' ? body : null;
  } catch {
    return null;
  }
}

async function loadPrincipal(request, env) {
  const token = parseCookies(request).qabs_session;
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
  const token = parseCookies(request).qabs_session;
  if (token) await requireDb(env).prepare('DELETE FROM sessions WHERE token_hash = ?').bind(await digestHex(token)).run();
  return json({ ok: true }, 200, { 'set-cookie': expiredSessionCookie() });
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

async function createOrder(request, env) {
  const principal = await loadPrincipal(request, env);
  if (!principal) return json({ error: 'UNAUTHENTICATED' }, 401);
  const body = await readBody(request);
  const tenantId = typeof body?.tenantId === 'string' ? body.tenantId : '';
  const storeId = typeof body?.storeId === 'string' ? body.storeId : '';
  const items = normalizeOrderItems(body?.items);
  if (!tenantId || !storeId || !items) return json({ error: 'INVALID_ORDER' }, 400);
  try {
    requireTenantMembership(principal, tenantId);
  } catch {
    return json({ error: 'FORBIDDEN' }, 403);
  }
  const store = await env.DB.prepare('SELECT id, tenant_id FROM stores WHERE id = ? AND tenant_id = ? LIMIT 1').bind(storeId, tenantId).first();
  if (!store) return json({ error: 'STORE_NOT_FOUND' }, 404);
  const id = requestId();
  await env.DB.prepare('INSERT INTO orders (id, tenant_id, store_id, status, items_json) VALUES (?, ?, ?, ?, ?)').bind(id, tenantId, storeId, 'draft', JSON.stringify(items)).run();
  return json({ order: { id, tenantId, storeId, status: 'draft', items } }, 201);
}

export async function handleRequest(request, env) {
  try {
    const url = new URL(request.url);
    if (request.method === 'GET' && url.pathname === '/healthz') return json({ ok: true, service: 'qabs-staging-customer-journey' });
    if (request.method === 'POST' && url.pathname === '/api/auth/register') return register(request, env);
    if (request.method === 'POST' && url.pathname === '/api/auth/login') return login(request, env);
    if (request.method === 'POST' && url.pathname === '/api/auth/logout') return logout(request, env);
    if (request.method === 'GET' && url.pathname === '/api/workspace') return workspace(request, env);
    if (request.method === 'POST' && url.pathname === '/api/stores') return createStore(request, env);
    if (request.method === 'POST' && url.pathname === '/api/orders') return createOrder(request, env);
    return json({ error: 'NOT_FOUND' }, 404);
  } catch (error) {
    console.error('staging-journey-error', error?.message || error);
    return json({ error: 'INTERNAL_ERROR' }, 500);
  }
}

export default { fetch: handleRequest };
