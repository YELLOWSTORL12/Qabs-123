import { createPasswordRecoveryHandler } from './passwordRecovery.mjs';
import { createEmailVerificationHandler } from './emailVerification.mjs';
const SERVICE_STATUSES = new Set(['draft', 'submitted', 'in_review', 'needs_information', 'accepted', 'rejected', 'completed', 'cancelled']);
const FORMATION_STATUSES = new Set(['draft', 'under_review', 'needs_information', 'submitted', 'approved', 'rejected', 'completed', 'cancelled']);
const TICKET_STATUSES = new Set(['open', 'in_progress', 'waiting_on_client', 'resolved', 'closed']);
const PRIORITIES = new Set(['low', 'medium', 'high', 'urgent']);

function id() { return crypto.randomUUID(); }
function now() { return new Date().toISOString(); }
function boundedText(value, max, fallback = '') {
  return typeof value === 'string' ? value.trim().slice(0, max) : fallback;
}
function parseJson(value, fallback = {}) {
  try { return value ? JSON.parse(value) : fallback; } catch { return fallback; }
}
async function audit(db, actorUserId, action, resourceType, resourceId, outcome = 'success', metadata = {}) {
  try {
    await db.prepare('INSERT INTO audit_events(id,actor_user_id,action,resource_type,resource_id,outcome,metadata_json) VALUES(?,?,?,?,?,?,?)')
      .bind(id(), actorUserId || null, action, resourceType, resourceId || null, outcome, JSON.stringify(metadata)).run();
  } catch { /* audit failure must not turn a successful user operation into a 500 */ }
}
function admin(row) { return ['owner', 'admin'].includes(row?.role); }
async function readAuth(request, env, currentSession, json) {
  if (!env.DB) return { error: json({ error: 'database_unavailable' }, 503) };
  const row = await currentSession(request, env);
  if (!row) return { error: json({ error: 'authentication_required' }, 401) };
  return { row };
}
async function mutateAuth(request, env, mutationSession) {
  return mutationSession(request, env);
}
async function ticketAccess(db, row, ticketId) {
  const ticket = await db.prepare('SELECT * FROM support_tickets WHERE id=?').bind(ticketId).first();
  if (!ticket) return null;
  return admin(row) || ticket.user_id === row.id ? ticket : null;
}

export function validateServiceRequestInput(data, partial = false) {
  if (!data || typeof data !== 'object' || Array.isArray(data)) return { ok: false, error: 'invalid_service_request' };
  const serviceKey = data.service_key === undefined && partial ? undefined : boundedText(data.service_key, 100);
  const payload = data.payload === undefined && partial ? undefined : data.payload;
  const status = data.status === undefined ? undefined : boundedText(data.status, 40);
  if (serviceKey !== undefined && !/^[a-z0-9][a-z0-9_.-]{1,99}$/.test(serviceKey)) return { ok: false, error: 'invalid_service_key' };
  if (payload !== undefined && (!payload || typeof payload !== 'object' || Array.isArray(payload))) return { ok: false, error: 'invalid_service_payload' };
  if (JSON.stringify(payload ?? {}).length > 12000) return { ok: false, error: 'service_payload_too_large' };
  if (status !== undefined && !SERVICE_STATUSES.has(status)) return { ok: false, error: 'invalid_service_status' };
  if (!partial && !serviceKey) return { ok: false, error: 'service_key_required' };
  return { ok: true, serviceKey, payload: partial ? payload : (payload ?? {}), status };
}

async function services(request, env, pathParts, deps) {
  const { json, readJson, currentSession, mutationSession } = deps;
  const requestId = pathParts[0] || null;
  if (request.method === 'GET') {
    const auth = await readAuth(request, env, currentSession, json);
    if (auth.error) return auth.error;
    if (requestId) {
      const item = await env.DB.prepare('SELECT id,customer_user_id,service_key,status,payload_json,created_at,updated_at FROM service_requests WHERE id=?').bind(requestId).first();
      if (!item || (item.customer_user_id !== auth.row.id && !admin(auth.row))) return json({ error: 'service_request_not_found' }, 404);
      return json({ request: { ...item, payload: parseJson(item.payload_json) } });
    }
    const result = admin(auth.row)
      ? await env.DB.prepare('SELECT id,customer_user_id,service_key,status,payload_json,created_at,updated_at FROM service_requests ORDER BY updated_at DESC LIMIT 200').all()
      : await env.DB.prepare('SELECT id,customer_user_id,service_key,status,payload_json,created_at,updated_at FROM service_requests WHERE customer_user_id=? ORDER BY updated_at DESC LIMIT 200').bind(auth.row.id).all();
    return json({ requests: (result.results || []).map(item => ({ ...item, payload: parseJson(item.payload_json) })) });
  }
  if (!requestId && request.method === 'POST') {
    const auth = await mutateAuth(request, env, mutationSession);
    if (auth.error) return auth.error;
    const valid = validateServiceRequestInput(await readJson(request));
    if (!valid.ok) return json({ error: valid.error }, 400);
    const requestRow = { id: id(), customer_user_id: auth.row.id, service_key: valid.serviceKey, status: 'draft', payload_json: JSON.stringify(valid.payload), created_at: now(), updated_at: now() };
    await env.DB.prepare('INSERT INTO service_requests(id,customer_user_id,service_key,status,payload_json,created_at,updated_at) VALUES(?,?,?,?,?,?,?)')
      .bind(requestRow.id, requestRow.customer_user_id, requestRow.service_key, requestRow.status, requestRow.payload_json, requestRow.created_at, requestRow.updated_at).run();
    await audit(env.DB, auth.row.id, 'service_request.create', 'service_request', requestRow.id);
    return json({ request: { ...requestRow, payload: valid.payload } }, 201);
  }
  if (requestId && request.method === 'PATCH') {
    const auth = await mutateAuth(request, env, mutationSession);
    if (auth.error) return auth.error;
    const existing = await env.DB.prepare('SELECT * FROM service_requests WHERE id=?').bind(requestId).first();
    if (!existing || (existing.customer_user_id !== auth.row.id && !admin(auth.row))) return json({ error: 'service_request_not_found' }, 404);
    const valid = validateServiceRequestInput(await readJson(request), true);
    if (!valid.ok) return json({ error: valid.error }, 400);
    const nextStatus = valid.status || existing.status;
    const isStoreSetup = existing.service_key === 'store.setup' || valid.serviceKey === 'store.setup';
    if (!admin(auth.row) && valid.status && !['draft', 'submitted', 'cancelled'].includes(valid.status)) return json({ error: 'service_status_forbidden' }, 403);
    if (isStoreSetup && !admin(auth.row)) {
      if (valid.serviceKey !== undefined && valid.serviceKey !== existing.service_key) return json({ error: 'service_key_locked' }, 403);
      if (valid.payload !== undefined && !['draft', 'needs_information'].includes(existing.status)) return json({ error: 'service_request_locked' }, 409);
      const allowed = { draft: ['draft', 'submitted', 'cancelled'], submitted: ['submitted', 'cancelled'], needs_information: ['needs_information', 'submitted', 'cancelled'] };
      if (!allowed[existing.status]?.includes(nextStatus)) return json({ error: 'service_transition_forbidden' }, 409);
    }
    const values = [valid.serviceKey || existing.service_key, nextStatus, valid.payload === undefined ? existing.payload_json : JSON.stringify(valid.payload), now(), requestId];
    let updated;
    if (isStoreSetup) {
      // Optimistic concurrency prevents stale merchant changes from overwriting a review.
      updated = await env.DB.prepare('UPDATE service_requests SET service_key=?,status=?,payload_json=?,updated_at=? WHERE id=? AND customer_user_id=? AND service_key=? AND status=? AND payload_json=? AND updated_at=? RETURNING id,customer_user_id,service_key,status,payload_json,created_at,updated_at')
        .bind(...values, existing.customer_user_id, existing.service_key, existing.status, existing.payload_json, existing.updated_at).first();
      if (!updated) return json({ error: 'service_request_changed' }, 409);
    } else {
      updated = await env.DB.prepare('UPDATE service_requests SET service_key=?,status=?,payload_json=?,updated_at=? WHERE id=? RETURNING id,customer_user_id,service_key,status,payload_json,created_at,updated_at')
        .bind(...values).first();
    }
    await audit(env.DB, auth.row.id, 'service_request.update', 'service_request', requestId);
    return json({ request: { ...updated, payload: parseJson(updated.payload_json) } });
  }
  return json({ error: 'method_not_allowed' }, 405, { Allow: 'GET, POST, PATCH' });
}

export function validateFormationInput(data, partial = false) {
  if (!data || typeof data !== 'object' || Array.isArray(data)) return { ok: false, error: 'invalid_formation_case' };
  const companyName = data.company_name === undefined && partial ? undefined : boundedText(data.company_name, 180);
  const jurisdiction = data.jurisdiction === undefined && partial ? undefined : boundedText(data.jurisdiction, 80);
  const entityType = data.entity_type === undefined && partial ? undefined : boundedText(data.entity_type, 80);
  const status = data.status === undefined ? undefined : boundedText(data.status, 40);
  if (!partial && (!companyName || !jurisdiction || !entityType)) return { ok: false, error: 'formation_fields_required' };
  if (status !== undefined && !FORMATION_STATUSES.has(status)) return { ok: false, error: 'invalid_formation_status' };
  return { ok: true, companyName, jurisdiction, entityType, status };
}
async function formation(request, env, pathParts, deps) {
  const { json, readJson, currentSession, mutationSession } = deps;
  const caseId = pathParts[0] || null;
  const docAction = pathParts[1] === 'documents';
  if (request.method === 'GET') {
    const auth = await readAuth(request, env, currentSession, json);
    if (auth.error) return auth.error;
    if (caseId) {
      const item = await env.DB.prepare('SELECT * FROM formation_cases WHERE id=?').bind(caseId).first();
      if (!item || (item.user_id !== auth.row.id && !admin(auth.row))) return json({ error: 'formation_case_not_found' }, 404);
      const docs = await env.DB.prepare('SELECT id,formation_case_id,document_type,document_name,content_hash,status,issued_at,created_at,updated_at FROM formation_case_documents WHERE formation_case_id=? ORDER BY updated_at DESC').bind(caseId).all();
      return json({ case: item, documents: docs.results || [] });
    }
    const result = admin(auth.row)
      ? await env.DB.prepare('SELECT * FROM formation_cases ORDER BY updated_at DESC LIMIT 200').all()
      : await env.DB.prepare('SELECT * FROM formation_cases WHERE user_id=? ORDER BY updated_at DESC LIMIT 200').bind(auth.row.id).all();
    return json({ cases: result.results || [] });
  }
  const auth = await mutateAuth(request, env, mutationSession);
  if (auth.error) return auth.error;
  if (!caseId && request.method === 'POST') {
    const valid = validateFormationInput(await readJson(request));
    if (!valid.ok) return json({ error: valid.error }, 400);
    const created = { id: id(), user_id: auth.row.id, company_name: valid.companyName, jurisdiction: valid.jurisdiction, entity_type: valid.entityType, status: 'draft', created_at: now(), updated_at: now() };
    await env.DB.prepare('INSERT INTO formation_cases(id,user_id,company_name,jurisdiction,entity_type,status,created_at,updated_at) VALUES(?,?,?,?,?,?,?,?)')
      .bind(created.id, created.user_id, created.company_name, created.jurisdiction, created.entity_type, created.status, created.created_at, created.updated_at).run();
    await audit(env.DB, auth.row.id, 'formation_case.create', 'formation_case', created.id);
    return json({ case: created }, 201);
  }
  if (caseId && docAction && request.method === 'POST') {
    const existing = await env.DB.prepare('SELECT id,user_id FROM formation_cases WHERE id=?').bind(caseId).first();
    if (!existing || (existing.user_id !== auth.row.id && !admin(auth.row))) return json({ error: 'formation_case_not_found' }, 404);
    const data = await readJson(request);
    const documentType = boundedText(data?.document_type, 80), documentName = boundedText(data?.document_name, 180), contentHash = boundedText(data?.content_hash, 128);
    if (!documentType || !documentName || (contentHash && !/^[A-Za-z0-9:_-]{8,128}$/.test(contentHash))) return json({ error: 'invalid_formation_document' }, 400);
    const created = { id: id(), formation_case_id: caseId, document_type: documentType, document_name: documentName, content_hash: contentHash || null, status: 'pending', created_at: now(), updated_at: now() };
    await env.DB.prepare('INSERT INTO formation_case_documents(id,formation_case_id,document_type,document_name,content_hash,status,created_at,updated_at) VALUES(?,?,?,?,?,?,?,?)')
      .bind(created.id, caseId, documentType, documentName, created.content_hash, created.status, created.created_at, created.updated_at).run();
    await audit(env.DB, auth.row.id, 'formation_document.add', 'formation_case_document', created.id);
    return json({ document: created }, 201);
  }
  if (caseId && request.method === 'PATCH') {
    const existing = await env.DB.prepare('SELECT * FROM formation_cases WHERE id=?').bind(caseId).first();
    if (!existing || (existing.user_id !== auth.row.id && !admin(auth.row))) return json({ error: 'formation_case_not_found' }, 404);
    const valid = validateFormationInput(await readJson(request), true);
    if (!valid.ok) return json({ error: valid.error }, 400);
    if (!admin(auth.row) && valid.status && !['draft', 'cancelled'].includes(valid.status)) return json({ error: 'formation_status_forbidden' }, 403);
    const updated = await env.DB.prepare('UPDATE formation_cases SET company_name=?,jurisdiction=?,entity_type=?,status=?,updated_at=? WHERE id=? RETURNING *')
      .bind(valid.companyName || existing.company_name, valid.jurisdiction || existing.jurisdiction, valid.entityType || existing.entity_type, valid.status || existing.status, now(), caseId).first();
    await audit(env.DB, auth.row.id, 'formation_case.update', 'formation_case', caseId);
    return json({ case: updated });
  }
  return json({ error: 'method_not_allowed' }, 405, { Allow: 'GET, POST, PATCH' });
}

async function notifications(request, env, pathParts, deps) {
  const { json, currentSession, mutationSession } = deps;
  const notificationId = pathParts[0] || null;
  if (request.method === 'GET') {
    const auth = await readAuth(request, env, currentSession, json);
    if (auth.error) return auth.error;
    const result = await env.DB.prepare('SELECT id,store_id,kind,title,body,resource_type,resource_id,read_at,created_at FROM notifications WHERE user_id=? ORDER BY created_at DESC LIMIT 200').bind(auth.row.id).all();
    return json({ notifications: result.results || [] });
  }
  if (request.method === 'POST' && notificationId && pathParts[1] === 'read') {
    const auth = await mutateAuth(request, env, mutationSession);
    if (auth.error) return auth.error;
    const updated = await env.DB.prepare('UPDATE notifications SET read_at=COALESCE(read_at,?) WHERE id=? AND user_id=? RETURNING id,read_at').bind(now(), notificationId, auth.row.id).first();
    if (!updated) return json({ error: 'notification_not_found' }, 404);
    return json({ notification: updated });
  }
  return json({ error: 'method_not_allowed' }, 405, { Allow: 'GET, POST' });
}

export function validateTicketInput(data) {
  if (!data || typeof data !== 'object' || Array.isArray(data)) return { ok: false, error: 'invalid_ticket' };
  const subject = boundedText(data.subject, 180), category = boundedText(data.category, 80), priority = boundedText(data.priority, 20) || 'medium';
  if (subject.length < 3 || !category || !PRIORITIES.has(priority)) return { ok: false, error: 'invalid_ticket_fields' };
  return { ok: true, subject, category, priority };
}
async function support(request, env, pathParts, deps) {
  const { json, readJson, currentSession, mutationSession } = deps;
  const ticketId = pathParts[0] || null;
  const messages = pathParts[1] === 'messages';
  if (request.method === 'GET') {
    const auth = await readAuth(request, env, currentSession, json);
    if (auth.error) return auth.error;
    if (ticketId) {
      const ticket = await ticketAccess(env.DB, auth.row, ticketId);
      if (!ticket) return json({ error: 'ticket_not_found' }, 404);
      const result = await env.DB.prepare('SELECT id,ticket_id,author_user_id,body,attachment_json,created_at FROM support_ticket_messages WHERE ticket_id=? ORDER BY created_at ASC').bind(ticketId).all();
      return json({ ticket, messages: result.results || [] });
    }
    const result = admin(auth.row)
      ? await env.DB.prepare('SELECT * FROM support_tickets ORDER BY updated_at DESC LIMIT 200').all()
      : await env.DB.prepare('SELECT * FROM support_tickets WHERE user_id=? ORDER BY updated_at DESC LIMIT 200').bind(auth.row.id).all();
    return json({ tickets: result.results || [] });
  }
  const auth = await mutateAuth(request, env, mutationSession);
  if (auth.error) return auth.error;
  if (!ticketId && request.method === 'POST') {
    const valid = validateTicketInput(await readJson(request));
    if (!valid.ok) return json({ error: valid.error }, 400);
    const created = { id: id(), user_id: auth.row.id, ticket_number: `QBS-${Date.now().toString(36).toUpperCase()}-${id().slice(0, 6).toUpperCase()}`, subject: valid.subject, category: valid.category, priority: valid.priority, status: 'open', created_at: now(), updated_at: now() };
    await env.DB.prepare('INSERT INTO support_tickets(id,user_id,ticket_number,subject,category,priority,status,created_at,updated_at) VALUES(?,?,?,?,?,?,?,?,?)').bind(created.id, created.user_id, created.ticket_number, created.subject, created.category, created.priority, created.status, created.created_at, created.updated_at).run();
    await audit(env.DB, auth.row.id, 'support_ticket.create', 'support_ticket', created.id);
    return json({ ticket: created }, 201);
  }
  if (ticketId && messages && request.method === 'POST') {
    const ticket = await ticketAccess(env.DB, auth.row, ticketId);
    if (!ticket) return json({ error: 'ticket_not_found' }, 404);
    const data = await readJson(request), body = boundedText(data?.body, 8000);
    if (body.length < 1) return json({ error: 'ticket_message_required' }, 400);
    const created = { id: id(), ticket_id: ticketId, author_user_id: auth.row.id, body, attachment_json: '[]', created_at: now() };
    await env.DB.prepare('INSERT INTO support_ticket_messages(id,ticket_id,author_user_id,body,attachment_json,created_at) VALUES(?,?,?,?,?,?)').bind(created.id, ticketId, auth.row.id, body, created.attachment_json, created.created_at).run();
    await env.DB.prepare('UPDATE support_tickets SET updated_at=? WHERE id=?').bind(created.created_at, ticketId).run();
    await audit(env.DB, auth.row.id, 'support_ticket.message', 'support_ticket', ticketId);
    return json({ message: created }, 201);
  }
  if (ticketId && request.method === 'PATCH') {
    if (!admin(auth.row)) return json({ error: 'admin_required' }, 403);
    const data = await readJson(request), status = boundedText(data?.status, 30), priority = boundedText(data?.priority, 20);
    if ((status && !TICKET_STATUSES.has(status)) || (priority && !PRIORITIES.has(priority))) return json({ error: 'invalid_ticket_update' }, 400);
    const updated = await env.DB.prepare('UPDATE support_tickets SET status=COALESCE(?,status),priority=COALESCE(?,priority),assigned_user_id=COALESCE(?,assigned_user_id),updated_at=? WHERE id=? RETURNING *').bind(status || null, priority || null, typeof data?.assigned_user_id === 'string' ? data.assigned_user_id : null, now(), ticketId).first();
    if (!updated) return json({ error: 'ticket_not_found' }, 404);
    await audit(env.DB, auth.row.id, 'support_ticket.update', 'support_ticket', ticketId);
    return json({ ticket: updated });
  }
  return json({ error: 'method_not_allowed' }, 405, { Allow: 'GET, POST, PATCH' });
}

async function billing(request, env, pathParts, deps) {
  const { json, currentSession } = deps;
  const auth = await readAuth(request, env, currentSession, json);
  if (auth.error) return auth.error;
  if (request.method !== 'GET') return json({ error: 'payment_provider_not_configured' }, 503);
  const resource = pathParts[0] || 'subscriptions';
  if (resource === 'subscriptions') {
    const result = await env.DB.prepare('SELECT id,user_id,store_id,plan_id,billing_cycle,provider,provider_subscription_id,current_price_minor,currency,status,renewal_at,created_at,updated_at FROM subscriptions WHERE user_id=? ORDER BY created_at DESC').bind(auth.row.id).all();
    return json({ subscriptions: result.results || [] });
  }
  if (resource === 'invoices') {
    const result = await env.DB.prepare('SELECT id,customer_user_id,invoice_number,currency,amount_minor,status,due_at,paid_at,created_at FROM invoices WHERE customer_user_id=? ORDER BY created_at DESC LIMIT 200').bind(auth.row.id).all();
    return json({ invoices: result.results || [] });
  }
  if (resource === 'transactions') {
    const result = await env.DB.prepare('SELECT id,user_id,store_id,order_id,invoice_id,provider,provider_transaction_id,amount_minor,currency,status,failure_code,created_at,updated_at FROM payment_transactions WHERE user_id=? ORDER BY created_at DESC LIMIT 200').bind(auth.row.id).all();
    return json({ transactions: result.results || [] });
  }
  return json({ error: 'billing_resource_not_found' }, 404);
}


async function analytics(request, env, deps) {
  const { json, currentSession } = deps;
  if (request.method !== 'GET') return json({ error: 'method_not_allowed' }, 405, { Allow: 'GET' });
  const auth = await readAuth(request, env, currentSession, json);
  if (auth.error) return auth.error;
  const storeId = new URL(request.url).searchParams.get('store_id');
  if (storeId && !admin(auth.row)) {
    const owned = await env.DB.prepare('SELECT id FROM stores WHERE id=? AND owner_user_id=?').bind(storeId, auth.row.id).first();
    if (!owned) return json({ error: 'store_not_found' }, 404);
  }
  const scope = storeId ? ' AND s.id=?' : '';
  const params = storeId ? [storeId] : [];
  const [stores, products, orders, sales, customers] = await Promise.all([
    storeId ? env.DB.prepare('SELECT COUNT(*) AS count FROM stores s WHERE s.id=?').bind(...params).first() : env.DB.prepare('SELECT COUNT(*) AS count FROM stores s WHERE s.owner_user_id=?').bind(auth.row.id).first(),
    storeId ? env.DB.prepare('SELECT COUNT(*) AS count FROM store_products p JOIN stores s ON s.id=p.store_id WHERE s.id=?').bind(...params).first() : env.DB.prepare('SELECT COUNT(*) AS count FROM store_products p JOIN stores s ON s.id=p.store_id WHERE s.owner_user_id=?').bind(auth.row.id).first(),
    storeId ? env.DB.prepare('SELECT COUNT(*) AS count FROM store_orders o JOIN stores s ON s.id=o.store_id WHERE s.id=?').bind(...params).first() : env.DB.prepare('SELECT COUNT(*) AS count FROM store_orders o JOIN stores s ON s.id=o.store_id WHERE s.owner_user_id=?').bind(auth.row.id).first(),
    storeId ? env.DB.prepare("SELECT COALESCE(SUM(o.total_minor),0) AS total_minor,currency FROM store_orders o JOIN stores s ON s.id=o.store_id WHERE s.id=? AND o.payment_status IN ('paid','authorized')").bind(...params).first() : env.DB.prepare("SELECT COALESCE(SUM(o.total_minor),0) AS total_minor,MIN(o.currency) AS currency FROM store_orders o JOIN stores s ON s.id=o.store_id WHERE s.owner_user_id=? AND o.payment_status IN ('paid','authorized')").bind(auth.row.id).first(),
    storeId ? env.DB.prepare('SELECT COUNT(*) AS count FROM store_customers c JOIN stores s ON s.id=c.store_id WHERE s.id=?').bind(...params).first() : env.DB.prepare('SELECT COUNT(*) AS count FROM store_customers c JOIN stores s ON s.id=c.store_id WHERE s.owner_user_id=?').bind(auth.row.id).first()
  ]);
  return json({ overview: { stores: Number(stores?.count || 0), products: Number(products?.count || 0), orders: Number(orders?.count || 0), customers: Number(customers?.count || 0), sales: { total_minor: Number(sales?.total_minor || 0), currency: sales?.currency || null } } });
}

async function wallet(request, env, pathParts, deps) {
  const { json, currentSession } = deps;
  if (request.method !== 'GET') return json({ error: 'wallet_mutations_require_payment_provider' }, 503);
  const auth = await readAuth(request, env, currentSession, json);
  if (auth.error) return auth.error;
  const currency = (new URL(request.url).searchParams.get('currency') || 'USD').toUpperCase();
  if (!/^[A-Z]{3}$/.test(currency)) return json({ error: 'invalid_currency' }, 400);
  const account = await env.DB.prepare('SELECT id,user_id,balance_minor,currency,status,created_at,updated_at FROM wallet_accounts WHERE user_id=? AND currency=?').bind(auth.row.id, currency).first();
  if (!account) return json({ wallet: null, ledger: [] });
  if (pathParts[0] === 'ledger') {
    const ledger = await env.DB.prepare('SELECT id,direction,amount_minor,reason,reference_type,reference_id,idempotency_key,created_at FROM wallet_ledger_entries WHERE wallet_id=? ORDER BY created_at DESC LIMIT 200').bind(account.id).all();
    return json({ wallet: account, ledger: ledger.results || [] });
  }
  return json({ wallet: account });
}

async function adminAudit(request, env, deps) {
  const { json, currentSession } = deps;
  const auth = await readAuth(request, env, currentSession, json);
  if (auth.error) return auth.error;
  if (!admin(auth.row)) return json({ error: 'admin_required' }, 403);
  const result = await env.DB.prepare('SELECT id,actor_user_id,action,resource_type,resource_id,outcome,metadata_json,created_at FROM audit_events ORDER BY created_at DESC LIMIT 500').all();
  return json({ events: result.results || [] });
}

export function createOperationsHandler(deps) {
  const handlePasswordRecovery = createPasswordRecoveryHandler(deps);
  const handleEmailVerification = createEmailVerificationHandler(deps);
  return async function handle(request, env, pathname) {
    const parts = pathname.split('/').filter(Boolean);
    if (parts[0] === 'auth' && parts[1] === 'password') {
      return handlePasswordRecovery(request, env, '/' + parts.join('/'));
    }
    if (parts[0] === 'auth' && (parts[1] === 'register' || (parts[1] === 'email' && ['verify', 'resend'].includes(parts[2])))) {
      return handleEmailVerification(request, env, '/' + parts.join('/'));
    }
    if (parts[0] === 'services' && parts[1] === 'requests') return services(request, env, parts.slice(2), deps);
    if (parts[0] === 'formation' && parts[1] === 'cases') return formation(request, env, parts.slice(2), deps);
    if (parts[0] === 'notifications') return notifications(request, env, parts.slice(1), deps);
    if (parts[0] === 'support' && parts[1] === 'tickets') return support(request, env, parts.slice(2), deps);
    if (parts[0] === 'billing') return billing(request, env, parts.slice(1), deps);
    if (parts[0] === 'analytics') return analytics(request, env, deps);
    if (parts[0] === 'wallet') return wallet(request, env, parts.slice(1), deps);
    if (parts[0] === 'admin' && parts[1] === 'audit') return adminAudit(request, env, deps);
    return null;
  };
}
