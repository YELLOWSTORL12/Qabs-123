import { canManageTenant } from '../../packages/permissions/index.mjs';

function methodView(row) {
  return { id: row.id, tenantId: row.tenant_id, kind: row.kind, provider: row.provider, label: row.label, last4: row.last4, status: row.status, isDefault: Boolean(row.is_default), createdAt: row.created_at, updatedAt: row.updated_at };
}

function validText(value, max = 120) { return typeof value === 'string' && value.trim().length > 0 && value.trim().length <= max && !/[<>\u0000-\u001f]/.test(value); }

function membership(principal, tenantId) { return principal.memberships?.find((item) => item.tenantId === tenantId); }

export function canManageBankingMethod(principal, tenantId) {
  return canManageTenant(principal, tenantId);
}

export async function bankingRoute(request, env, { json, loadPrincipal }) {
  const url = new URL(request.url);
  if (!url.pathname.startsWith('/api/banking/methods')) return null;
  const principal = await loadPrincipal(request, env);
  if (!principal) return json({ error: 'UNAUTHENTICATED' }, 401);
  const parts = url.pathname.split('/').filter(Boolean);
  const methodId = parts[3] || null;
  const db = env.DB;
  if (!db) return json({ error: 'DB_NOT_CONFIGURED' }, 503);
  if (request.method === 'GET') {
    const tenantId = url.searchParams.get('tenantId') || principal.memberships?.[0]?.tenantId;
    if (!tenantId || !membership(principal, tenantId)) return json({ error: 'FORBIDDEN' }, 403);
    const rows = await db.prepare('SELECT * FROM banking_methods WHERE tenant_id = ? AND status != ? ORDER BY is_default DESC, created_at DESC').bind(tenantId, 'disabled').all();
    return json({ methods: (rows.results || []).map(methodView) });
  }
  if (request.headers.get('Origin') !== env.APP_ORIGIN) return json({ error: 'ORIGIN_REJECTED' }, 403);
  const body = await request.json().catch(() => null);
  if (request.method === 'POST') {
    const tenantId = typeof body?.tenantId === 'string' ? body.tenantId : '';
    if (!canManageBankingMethod(principal, tenantId)) return json({ error: 'FORBIDDEN' }, 403);
    const kind = body?.kind === 'provider' || body?.kind === 'bank_transfer' ? body.kind : '';
    const provider = typeof body?.provider === 'string' ? body.provider.trim() : '';
    const label = typeof body?.label === 'string' ? body.label.trim() : '';
    const last4 = body?.last4 == null || body.last4 === '' ? null : String(body.last4).trim();
    if (!kind || !validText(provider, 80) || !validText(label, 160) || (last4 !== null && !/^\d{4}$/.test(last4))) return json({ error: 'INVALID_BANKING_METHOD' }, 400);
    const id = crypto.randomUUID();
    await db.prepare('INSERT INTO banking_methods (id, tenant_id, kind, provider, label, last4) VALUES (?, ?, ?, ?, ?, ?)').bind(id, tenantId, kind, provider, label, last4).run();
    const row = await db.prepare('SELECT * FROM banking_methods WHERE id = ?').bind(id).first();
    return json({ method: methodView(row) }, 201);
  }
  if (!methodId) return json({ error: 'METHOD_ID_REQUIRED' }, 400);
  const row = await db.prepare('SELECT * FROM banking_methods WHERE id = ?').bind(methodId).first();
  if (!row || !membership(principal, row.tenant_id)) return json({ error: 'NOT_FOUND' }, 404);
  if (!canManageBankingMethod(principal, row.tenant_id)) return json({ error: 'FORBIDDEN' }, 403);
  if (request.method === 'DELETE') {
    await db.prepare('UPDATE banking_methods SET status = ?, updated_at = CURRENT_TIMESTAMP WHERE id = ?').bind('disabled', methodId).run();
    return json({ ok: true });
  }
  if (request.method === 'PATCH') {
    const label = body?.label;
    const status = body?.status;
    if (label !== undefined && !validText(label, 160)) return json({ error: 'INVALID_LABEL' }, 400);
    if (status !== undefined && !['pending', 'verified', 'disabled', 'rejected'].includes(status)) return json({ error: 'INVALID_STATUS' }, 400);
    await db.prepare('UPDATE banking_methods SET label = COALESCE(?, label), status = COALESCE(?, status), updated_at = CURRENT_TIMESTAMP WHERE id = ?').bind(label === undefined ? null : label.trim(), status === undefined ? null : status, methodId).run();
    const updated = await db.prepare('SELECT * FROM banking_methods WHERE id = ?').bind(methodId).first();
    return json({ method: methodView(updated) });
  }
  return json({ error: 'METHOD_NOT_ALLOWED' }, 405);
}
