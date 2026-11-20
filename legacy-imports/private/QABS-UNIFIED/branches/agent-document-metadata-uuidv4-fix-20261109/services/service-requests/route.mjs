import { AuthorizationError, isOperationsPrincipal } from '../../packages/permissions/index.mjs';
import { createLocalAuditEvent, emitLocalAudit } from '../audit/index.mjs';
import { authorizeServiceRequestList, createServiceRequest, transitionServiceRequest } from './index.mjs';

function view(row, { redact = false } = {}) {
  const base = { id: row.id, tenantId: row.tenant_id, serviceKey: row.service_key, status: row.status, createdAt: row.created_at, updatedAt: row.updated_at };
  return redact ? base : { ...base, requesterId: row.requester_id, summary: row.summary };
}

function safeAuditIdentifier(value) {
  return typeof value === 'string' && /^[A-Za-z0-9._:-]{1,128}$/.test(value) ? value : null;
}

async function auditList(audit, request, principal, tenantId, result) {
  if (typeof audit !== 'function') return;
  const event = createLocalAuditEvent({
    actorId: principal?.id || 'anonymous',
    action: 'service_request.list',
    tenantId: safeAuditIdentifier(tenantId),
    requestId: safeAuditIdentifier(request.headers.get('x-request-id')),
    result,
  });
  await emitLocalAudit(audit, event);
}

export async function serviceRequestRoute(request, env, { json, loadPrincipal, audit }) {
  const url = new URL(request.url);
  if (!url.pathname.startsWith('/api/service-requests')) return null;
  const parts = url.pathname.split('/').filter(Boolean);
  const requestId = parts[2] || null;
  const isListRequest = request.method === 'GET' && !requestId;
  const requestedTenantId = isListRequest ? (url.searchParams.get('tenantId') || null) : null;
  const principal = await loadPrincipal(request, env);
  if (!principal) {
    if (isListRequest) await auditList(audit, request, null, requestedTenantId, 'unauthenticated');
    return json({ error: 'UNAUTHENTICATED' }, 401);
  }
  if (!env.DB) {
    if (isListRequest) await auditList(audit, request, principal, requestedTenantId, 'failure');
    return json({ error: 'DB_NOT_CONFIGURED' }, 503);
  }
  if (request.method === 'POST' && !requestId) {
    const body = await request.json().catch(() => null);
    const tenantId = typeof body?.tenantId === 'string' ? body.tenantId : '';
    try {
      const record = createServiceRequest(principal, tenantId, body, new Date().toISOString());
      await env.DB.prepare('INSERT INTO service_requests (id, tenant_id, requester_id, service_key, summary, status, created_at, updated_at) VALUES (?, ?, ?, ?, ?, ?, ?, ?)').bind(record.id, record.tenantId, record.requesterId, record.serviceKey, record.summary, record.status, record.createdAt, record.updatedAt).run();
      return json({ request: record }, 201);
    } catch (error) {
      if (error instanceof AuthorizationError || error?.name === 'ServiceRequestError') return json({ error: error.code || 'INVALID_REQUEST' }, error.code === 'FORBIDDEN' ? 403 : 400);
      throw error;
    }
  }
  if (isListRequest) {
    const rawTenantId = url.searchParams.get('tenantId');
    const tenantId = rawTenantId === null || rawTenantId === '' ? null : rawTenantId;
    const rawStatus = url.searchParams.get('status');
    const status = rawStatus === null || rawStatus === '' ? null : rawStatus;
    const rawPage = url.searchParams.get('page');
    const rawPageSize = url.searchParams.get('pageSize');
    const parseBoundedInteger = (value, fallback, max) => {
      if (value === null || /^\d+$/.test(value) === false) return value === null ? fallback : null;
      const parsed = Number(value);
      return Number.isSafeInteger(parsed) && parsed >= 1 && parsed <= max ? parsed : null;
    };
    const page = parseBoundedInteger(rawPage, 1, 1000000);
    const pageSize = parseBoundedInteger(rawPageSize, 25, 100);
    if (page === null || pageSize === null) {
      await auditList(audit, request, principal, tenantId, 'failure');
      return json({ error: 'INVALID_PAGINATION' }, 400);
    }
    let scope;
    try {
      scope = authorizeServiceRequestList(principal, { tenantId, status });
    } catch (error) {
      if (error instanceof AuthorizationError || error?.name === 'ServiceRequestError') {
        const forbidden = error.code === 'FORBIDDEN';
        await auditList(audit, request, principal, tenantId, forbidden ? 'forbidden' : 'failure');
        return json({ error: error.code || 'INVALID_REQUEST' }, forbidden ? 403 : 400);
      }
      throw error;
    }
    const where = [];
    const params = [];
    if (scope.tenantId !== null) {
      where.push('tenant_id = ?');
      params.push(scope.tenantId);
    }
    if (scope.status !== null) {
      where.push('status = ?');
      params.push(scope.status);
    }
    const whereSql = where.length ? ` WHERE ${where.join(' AND ')}` : '';
    let total;
    let rows;
    try {
      const totalRow = await env.DB.prepare(`SELECT COUNT(*) AS total FROM service_requests${whereSql}`).bind(...params).first();
      total = Number(totalRow?.total || 0);
      const offset = (page - 1) * pageSize;
      rows = await env.DB.prepare(`SELECT * FROM service_requests${whereSql} ORDER BY created_at DESC, id DESC LIMIT ? OFFSET ?`).bind(...params, pageSize, offset).all();
    } catch (error) {
      await auditList(audit, request, principal, scope.tenantId, 'failure');
      throw error;
    }
    await auditList(audit, request, principal, scope.tenantId, 'success');
    return json({
      requests: (rows.results || []).map((row) => view(row, { redact: isOperationsPrincipal(principal) })),
      page,
      pageSize,
      total,
      totalPages: total === 0 ? 0 : Math.ceil(total / pageSize),
      tenantId: scope.tenantId,
      status: scope.status,
    });
  }
  if (request.method === 'PATCH' && requestId) {
    const body = await request.json().catch(() => null);
    const row = await env.DB.prepare('SELECT * FROM service_requests WHERE id = ? LIMIT 1').bind(requestId).first();
    if (!row) return json({ error: 'NOT_FOUND' }, 404);
    try {
      const updated = transitionServiceRequest(principal, view(row), body?.status, new Date().toISOString());
      await env.DB.prepare('UPDATE service_requests SET status = ?, updated_at = ? WHERE id = ?').bind(updated.status, updated.updatedAt, requestId).run();
      return json({ request: view(updated, { redact: isOperationsPrincipal(principal) }) });
    } catch (error) {
      if (error instanceof AuthorizationError || error?.name === 'ServiceRequestError') return json({ error: error.code || 'INVALID_TRANSITION' }, error.code === 'FORBIDDEN' ? 403 : 409);
      throw error;
    }
  }
  return json({ error: 'METHOD_NOT_ALLOWED' }, 405);
}
