const PROVIDERS = new Set(['stripe', 'tap', 'moyasar', 'paypal', 'cod']);
const CURRENCY_RE = /^[A-Z]{3}$/;
const encoder = new TextEncoder();
function id() { return crypto.randomUUID(); }
function now() { return new Date().toISOString(); }
function jsonValue(value) { return typeof value === 'string' ? value : JSON.stringify(value ?? {}); }
export function validatePaymentIntent(data, { idempotencyKey = '' } = {}) {
  if (!data || typeof data !== 'object' || Array.isArray(data)) return { ok: false, error: 'invalid_payment_intent' };
  const provider = typeof data.provider === 'string' ? data.provider.trim().toLowerCase() : '';
  const amountMinor = Number(data.amount_minor);
  const currency = typeof data.currency === 'string' ? data.currency.trim().toUpperCase() : '';
  const orderId = data.order_id == null ? null : String(data.order_id);
  const invoiceId = data.invoice_id == null ? null : String(data.invoice_id);
  if (!PROVIDERS.has(provider) || !Number.isSafeInteger(amountMinor) || amountMinor <= 0 || amountMinor > 100000000000 || !CURRENCY_RE.test(currency)) return { ok: false, error: 'invalid_payment_intent' };
  if (orderId && !/^[A-Za-z0-9-]{8,120}$/.test(orderId)) return { ok: false, error: 'invalid_order_reference' };
  if (invoiceId && !/^[A-Za-z0-9-]{8,120}$/.test(invoiceId)) return { ok: false, error: 'invalid_invoice_reference' };
  if (!/^[A-Za-z0-9._:-]{8,160}$/.test(idempotencyKey)) return { ok: false, error: 'idempotency_key_required' };
  return { ok: true, values: { provider, amountMinor, currency, orderId, invoiceId, idempotencyKey } };
}
async function hmacHex(secret, body) {
  const key = await crypto.subtle.importKey('raw', encoder.encode(secret), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  const bytes = new Uint8Array(await crypto.subtle.sign('HMAC', key, encoder.encode(body)));
  return Array.from(bytes, byte => byte.toString(16).padStart(2, '0')).join('');
}
function constantTimeEqual(a, b) {
  if (!a || !b || a.length !== b.length) return false;
  let mismatch = 0; for (let i = 0; i < a.length; i++) mismatch |= a.charCodeAt(i) ^ b.charCodeAt(i); return mismatch === 0;
}
export async function verifyWebhookSignature(secret, body, header) {
  if (typeof secret !== 'string' || secret.length < 16 || typeof header !== 'string') return false;
  const supplied = header.trim().replace(/^sha256=/i, '').toLowerCase();
  if (!/^[a-f0-9]{64}$/.test(supplied)) return false;
  return constantTimeEqual(await hmacHex(secret, body), supplied);
}
function eventStatus(type) {
  const value = String(type || '').toLowerCase();
  if (/(succeed|paid|captur|complete)/.test(value)) return 'succeeded';
  if (/(authoriz|pending|process|created)/.test(value)) return 'authorized';
  if (/(refund)/.test(value)) return 'refunded';
  if (/(fail|declin|cancel|expire)/.test(value)) return 'failed';
  return null;
}
async function access(request, env, storeId, deps, mutate = false) {
  const auth = mutate ? await deps.mutationSession(request, env) : { row: await deps.currentSession(request, env) };
  if (auth.error) return auth;
  if (!auth.row) return { error: deps.json({ error: 'authentication_required' }, 401) };
  const permission = mutate ? 'finance.manage' : 'finance.read';
  const store = await env.DB.prepare(`SELECT id,owner_user_id FROM stores WHERE id=? AND (owner_user_id=? OR EXISTS (SELECT 1 FROM store_member_permissions sm JOIN store_members membership ON membership.store_id=sm.store_id AND membership.user_id=sm.user_id WHERE sm.store_id=stores.id AND sm.user_id=? AND sm.permission_key=?))`).bind(storeId, auth.row.id, auth.row.id, permission).first();
  return store ? { row: auth.row, store } : { error: deps.json({ error: 'store_not_found' }, 404) };
}
export function createPaymentHandler(deps) {
  return async function handle(request, env, storeId, provider = null) {
    if (!env.DB) return deps.json({ error: 'database_unavailable' }, 503);
    if (provider) {
      if (request.method !== 'POST') return deps.json({ error: 'method_not_allowed' }, 405, { Allow: 'POST' });
      const secret = env[`PAYMENT_WEBHOOK_SECRET_${provider.toUpperCase()}`] || env.PAYMENT_WEBHOOK_SECRET;
      if (!secret) return deps.json({ error: 'payment_webhook_not_configured' }, 503);
      const body = await request.text();
      if (body.length > 262144) return deps.json({ error: 'webhook_too_large' }, 413);
      if (!await verifyWebhookSignature(secret, body, request.headers.get('X-QABS-Signature'))) return deps.json({ error: 'webhook_signature_invalid' }, 401);
      let event; try { event = JSON.parse(body); } catch { return deps.json({ error: 'invalid_webhook_json' }, 400); }
      const eventId = typeof event?.id === 'string' ? event.id : typeof event?.event_id === 'string' ? event.event_id : '';
      const eventType = typeof event?.type === 'string' ? event.type : 'unknown';
      if (!/^[A-Za-z0-9._:-]{6,180}$/.test(eventId)) return deps.json({ error: 'webhook_event_id_required' }, 400);
      const payloadHash = await hmacHex(secret, body);
      const inserted = await env.DB.prepare("INSERT INTO payment_webhook_events(id,provider,provider_event_id,event_type,payload_hash,status) VALUES(?,?,?,?,?,'received') ON CONFLICT(provider,provider_event_id) DO NOTHING RETURNING id").bind(id(), provider, eventId, eventType, payloadHash).first();
      if (!inserted) return deps.json({ accepted: true, replayed: true });
      const object = event?.data?.object || event?.data || event;
      const providerTransactionId = typeof object?.id === 'string' ? object.id : typeof object?.transaction_id === 'string' ? object.transaction_id : '';
      const status = eventStatus(eventType);
      let transaction = null;
      if (providerTransactionId && status) {
        transaction = await env.DB.prepare('UPDATE payment_transactions SET status=?,failure_code=?,updated_at=? WHERE provider=? AND provider_transaction_id=? RETURNING id,order_id,invoice_id,status').bind(status, status === 'failed' ? eventType : null, now(), provider, providerTransactionId).first();
        if (transaction?.order_id) {
          const orderStatus = status === 'succeeded' ? 'paid' : status === 'refunded' ? 'refunded' : status === 'failed' ? 'failed' : 'pending';
          await env.DB.prepare('UPDATE store_orders SET payment_status=?,updated_at=? WHERE id=?').bind(orderStatus, now(), transaction.order_id).run();
        }
        if (transaction?.invoice_id && status === 'succeeded') await env.DB.prepare("UPDATE invoices SET status='paid',paid_at=? WHERE id=?").bind(now(), transaction.invoice_id).run();
      }
      await env.DB.prepare("UPDATE payment_webhook_events SET processed_at=?,status=? WHERE id=?").bind(now(), transaction ? 'processed' : 'ignored', inserted.id).run();
      return deps.json({ accepted: true, processed: Boolean(transaction), transactionId: transaction?.id || null });
    }
    const auth = await access(request, env, storeId, deps, request.method !== 'GET');
    if (auth.error) return auth.error;
    if (request.method === 'GET') {
      const result = await env.DB.prepare('SELECT id,store_id,order_id,invoice_id,provider,provider_transaction_id,amount_minor,currency,status,failure_code,created_at,updated_at FROM payment_transactions WHERE store_id=? ORDER BY created_at DESC LIMIT 200').bind(storeId).all();
      return deps.json({ transactions: result.results || [] });
    }
    if (request.method !== 'POST') return deps.json({ error: 'method_not_allowed' }, 405, { Allow: 'GET, POST' });
    const data = await deps.readJson(request);
    const valid = validatePaymentIntent(data, { idempotencyKey: request.headers.get('Idempotency-Key') || data?.idempotency_key || '' });
    if (!valid.ok) return deps.json({ error: valid.error }, 400);
    const v = valid.values;
    if (v.orderId) {
      const order = await env.DB.prepare('SELECT id FROM store_orders WHERE id=? AND store_id=?').bind(v.orderId, storeId).first();
      if (!order) return deps.json({ error: 'order_not_found' }, 404);
    }
    if (v.invoiceId) {
      const schema = await env.DB.prepare('PRAGMA table_info(invoices)').all();
      const columns = new Set((schema.results || []).map(column => column.name));
      const ownerColumn = columns.has('customer_user_id') ? 'customer_user_id' : columns.has('user_id') ? 'user_id' : null;
      const amountColumn = columns.has('amount_minor') ? 'amount_minor' : columns.has('total_minor') ? 'total_minor' : null;
      if (!ownerColumn || !amountColumn || !columns.has('currency')) {
        return deps.json({ error: 'invoice_schema_unsupported' }, 503);
      }
      const predicates = ['id=?', ownerColumn + '=?'];
      const bindings = [v.invoiceId, auth.row.id];
      if (columns.has('store_id')) {
        predicates.push('(store_id IS NULL OR store_id=?)');
        bindings.push(storeId);
      }
      const invoice = await env.DB.prepare(
        `SELECT id,${amountColumn} AS amount_minor,currency FROM invoices WHERE ${predicates.join(' AND ')}`
      ).bind(...bindings).first();
      if (!invoice) return deps.json({ error: 'invoice_not_found' }, 404);
      if (Number(invoice.amount_minor) !== v.amountMinor || String(invoice.currency).toUpperCase() !== v.currency) {
        return deps.json({ error: 'invoice_amount_mismatch' }, 409);
      }
    }
    if (v.provider !== 'cod') return deps.json({ error: 'payment_provider_not_configured', provider: v.provider, integrationRequired: true }, 503);
    const existing = await env.DB.prepare('SELECT id,status FROM payment_transactions WHERE user_id=? AND idempotency_key=?').bind(auth.row.id, v.idempotencyKey).first();
    if (existing) return deps.json({ transaction: existing, replayed: true });
    const transaction = { id: id(), user_id: auth.row.id, store_id: storeId, order_id: v.orderId, invoice_id: v.invoiceId, provider: v.provider, provider_transaction_id: null, idempotency_key: v.idempotencyKey, amount_minor: v.amountMinor, currency: v.currency, status: 'pending', created_at: now(), updated_at: now() };
    await env.DB.prepare('INSERT INTO payment_transactions(id,user_id,store_id,order_id,invoice_id,provider,provider_transaction_id,idempotency_key,amount_minor,currency,status,created_at,updated_at) VALUES(?,?,?,?,?,?,?,?,?,?,?,?,?)').bind(transaction.id, transaction.user_id, transaction.store_id, transaction.order_id, transaction.invoice_id, transaction.provider, transaction.provider_transaction_id, transaction.idempotency_key, transaction.amount_minor, transaction.currency, transaction.status, transaction.created_at, transaction.updated_at).run();
    return deps.json({ transaction }, 201);
  };
}
