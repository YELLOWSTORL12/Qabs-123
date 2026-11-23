import { getFormation } from '../qabs-company-formation-page/formation-packed.mjs';
import { currentUser } from './auth.mjs';
import { ensureSchema, tenantFor } from './platform.mjs';

const JSON_HEADERS = { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' };
const STATES = new Set('AL AK AZ AR CA CO CT DE DC FL GA HI ID IL IN IA KS KY LA ME MD MA MI MN MS MO MT NE NV NH NJ NM NY NC ND OH OK OR PA RI SC SD TN TX UT VT VA WA WV WI WY'.split(' '));
const PACKAGE_CENTS = { starter: 0, complete: 29900, premium: 59900 };
const ADDON_CENTS = { ein: 7000, operating_agreement: 5000, agent_renew: 9900, annual_report: 7500, good_standing: 2500, expedited: 10000, name_reserve: 2500, extra_copies: 1000 };
const json = (value, status = 200) => new Response(JSON.stringify(value), { status, headers: JSON_HEADERS });
const now = () => new Date().toISOString();
const validUuid = value => typeof value === 'string' && /^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/i.test(value);
const csrfCookie = () => `__Host-qabs_csrf=${crypto.randomUUID()}; Path=/; Secure; SameSite=Strict`;
function csrfFromRequest(request) {
  const values = (request.headers.get('cookie') || '').split(';').map(part => part.trim()).filter(part => part.startsWith('__Host-qabs_csrf='));
  if (values.length !== 1) return '';
  const token = values[0].slice('__Host-qabs_csrf='.length);
  return /^[A-Za-z0-9-]{20,80}$/.test(token) ? token : '';
}
export function selectionFromBody(body) {
  if (!body || typeof body !== 'object' || Array.isArray(body)) return null;
  if (Object.keys(body).some(key => !['attempt_id','entity','state','company_name','activity','package','addons'].includes(key))) return null;
  if (!validUuid(body.attempt_id) || !['LLC', 'C-Corp'].includes(body.entity) || !STATES.has(body.state)) return null;
  if (typeof body.company_name !== 'string' || !body.company_name.trim() || body.company_name.length > 160) return null;
  if (typeof body.activity !== 'string' || body.activity.length > 1500) return null;
  if (!Object.hasOwn(PACKAGE_CENTS, body.package)) return null;
  if (!Array.isArray(body.addons) || body.addons.length > 8 || new Set(body.addons).size !== body.addons.length || body.addons.some(key => typeof key !== 'string' || !Object.hasOwn(ADDON_CENTS, key))) return null;
  if (body.package !== 'starter' && body.addons.some(key => ['ein','operating_agreement'].includes(key))) return null;
  const addons = [...body.addons].sort();
  return {
    entity: body.entity,
    state: body.state,
    company_name: body.company_name.trim(),
    activity: body.activity.trim(),
    package: body.package,
    addons,
    service_cents: PACKAGE_CENTS[body.package] + addons.reduce((sum, key) => sum + ADDON_CENTS[key], 0),
    currency: 'USD',
    governmentFeesVerified: false,
    totalPayable: null,
    checkoutReady: false
  };
}

async function apiRoute(request, env, path, url) {
  const supported = path === '/api/me'
    || path === '/api/formation-selections'
    || path === '/api/formation-details'
    || path === '/api/formation-documents'
    || path.startsWith('/api/formation-documents/');
  if (!supported) return null;
  if (!env.DB) return json({ error: 'DATABASE_UNAVAILABLE' }, 503);
  const user = await currentUser(env.DB, request);
  if (!user) return json({ error: 'AUTH_REQUIRED' }, 401);
  if (path === '/api/me' && request.method === 'GET') {
    return json({ id: user.id, email: user.email, role: user.role, csrf: csrfFromRequest(request) });
  }
  if (path === '/api/formation-selections' && request.method === 'POST') {
    await ensureSchema(env.DB);
    const membership = await tenantFor(env.DB, user);
    if (!membership) return json({ error: 'TENANT_UNAVAILABLE' }, 503);
    let body;
    try { body = await request.json(); } catch { return json({ error: 'INVALID_SELECTION' }, 400); }
    const selection = selectionFromBody(body);
    if (!selection) return json({ error: 'INVALID_SELECTION' }, 400);
    const payloadJson = JSON.stringify(selection);
    const requestId = crypto.randomUUID();
    const timestamp = now();
    await env.DB.batch([
      env.DB.prepare("INSERT INTO staging_requests (id, tenant_id, created_by, kind, status, payload_json, attempt_id, created_at, updated_at) VALUES (?1, ?2, ?3, 'company_formation', 'draft', ?4, ?5, ?6, ?6) ON CONFLICT(tenant_id, attempt_id) DO NOTHING").bind(requestId, membership.tenant_id, user.id, payloadJson, body.attempt_id, timestamp),
      env.DB.prepare("INSERT INTO staging_audit_events (id, tenant_id, actor_id, action, resource_type, resource_id, metadata_json, created_at) SELECT ?1, tenant_id, created_by, 'formation.selection.saved', 'company_formation', id, ?2, created_at FROM staging_requests WHERE id = ?3 AND tenant_id = ?4 AND created_at = ?5").bind('aud_' + crypto.randomUUID(), JSON.stringify({ state: selection.state, package: selection.package }), requestId, membership.tenant_id, timestamp)
    ]);
    const row = (await env.DB.prepare('SELECT id, created_by, kind, status, payload_json, created_at FROM staging_requests WHERE tenant_id = ?1 AND attempt_id = ?2').bind(membership.tenant_id, body.attempt_id).first());
    if (!row || row.created_by !== user.id || row.kind !== 'company_formation') return json({ error: 'IDEMPOTENCY_CONFLICT' }, 409);
    if (row.payload_json !== payloadJson) return json({ error: 'ATTEMPT_CONFLICT' }, 409);
    return json({ id: row.id, selection: JSON.parse(row.payload_json), status: row.status, paymentConfirmed: false, documentsCollected: false, duplicate: row.id !== requestId }, row.id === requestId ? 201 : 200);
  }
  if (path === '/api/formation-selections' && request.method === 'GET') {
    await ensureSchema(env.DB);
    const membership = await tenantFor(env.DB, user);
    const id = url.searchParams.get('id') || '';
    if (!validUuid(id)) return json({ error: 'REQUEST_NOT_FOUND' }, 404);
    const row = await env.DB.prepare("SELECT id, payload_json, created_at FROM staging_requests WHERE id = ?1 AND tenant_id = ?2 AND created_by = ?3 AND kind = 'company_formation'").bind(id, membership.tenant_id, user.id).first();
    if (!row) return json({ error: 'REQUEST_NOT_FOUND' }, 404);
    return json({ id: row.id, selection: JSON.parse(row.payload_json), createdAt: row.created_at, paymentConfirmed: false });
  }
  if (path === '/api/formation-details' || path === '/api/formation-documents' || path.startsWith('/api/formation-documents/')) {
    return json({ error: 'FORMATION_PRIVATE_DATA_NOT_CONFIGURED', detailsReady: false, documentsReady: false, payments: false }, 503);
  }
  return null;
}

export async function formationRoute(request, env, url) {
  const path = url.pathname;
  const assets = {
    '/studio/formation': 'HTML',
    '/studio/formation/': 'HTML',
    '/workspace/formation': 'HTML',
    '/workspace/formation/': 'HTML',
    '/studio/formation.css': 'CSS',
    '/workspace/formation.css': 'CSS',
    '/studio/formation.js': 'JS',
    '/workspace/formation.js': 'JS'
  };
  if (['GET','HEAD'].includes(request.method) && assets[path]) {
    const data = await getFormation();
    const kind = assets[path];
    let content = kind === 'HTML' && url.searchParams.get('embed') === '1' ? data[kind].replace('<body>', '<body class="embedded">') : data[kind];
    if (kind === 'JS') {
      content = content
        .replace("a.href='/studio';", "a.href='/login?portal=workspace';")
        .replace("a.href='/studio#/company-formation/requests';", "a.href='/workspace';")
        .replace("data={entity:'LLC',state:stateCodes[sel.state]", "data={entity:sel.type==='c-corp'?'C-Corp':'LLC',state:stateCodes[sel.state]")
        .replace("current={entity:'LLC',state:stateCodes[s.state]", "current={entity:s.type==='c-corp'?'C-Corp':'LLC',state:stateCodes[s.state]")
        .replace("lastPayload=JSON.stringify({entity:'LLC',state:s.state", "lastPayload=JSON.stringify({entity:s.entity==='C-Corp'?'C-Corp':'LLC',state:s.state")
        .replace("const s=d.selection;$('#stateSelect').value=Object.keys(stateCodes).find(k=>stateCodes[k]===s.state);", "const s=d.selection;$('#stateSelect').value=Object.keys(stateCodes).find(k=>stateCodes[k]===s.state);const entityChoice=document.querySelector('input[name=\\"ctype\\"][value=\\"'+(s.entity==='C-Corp'?'c-corp':'llc')+'\\"]');if(entityChoice)entityChoice.checked=true;");
    }
    if (kind === 'HTML') {
      content = content
        .replace('Operational preview: package selection and private encrypted business/owner details can be saved after verified-email sign-in. Private document upload is available after saving required details.', 'Staging preview: package selection can be saved after sign-in. Private business/owner details and document uploads are disabled in this isolated preview.')
        .replace('نسخة تشغيلية قيد الاستكمال: يمكن حفظ الباقة وبيانات النشاط والملاك مشفّرة بعد الدخول ببريد موثّق. يتاح رفع وثائق خاصة بعد حفظ البيانات الإلزامية.', 'معاينة Staging معزولة: يمكن حفظ اختيار الباقة بعد تسجيل الدخول. حفظ بيانات الملاك والنشاط ورفع الوثائق الخاصة غير مفعّل في هذه النسخة.')
        .replace('Verified email required. Details are saved encrypted to your private draft.', 'Private business and owner detail storage is not enabled in this isolated preview.')
        .replace('يلزم بريد موثّق. تُحفظ البيانات مشفّرة في مسودتك الخاصة.', 'حفظ بيانات النشاط والملاك الخاصة غير مفعّل في نسخة المعاينة المعزولة.')
        .replace('Save your required details first. Upload one passport and one address proof for each owner.', 'Private document upload is disabled in this isolated preview.')
        .replace('احفظ البيانات الإلزامية أولًا. ارفع جوازًا وإثبات عنوان لكل مالك.', 'رفع الوثائق الخاصة غير مفعّل في نسخة المعاينة المعزولة.')
        .replace('id="saveDetails" data-en=', 'id="saveDetails" disabled data-en=')
        .replace('id="uploadPassport" data-en=', 'id="uploadPassport" disabled data-en=')
        .replace('id="uploadAddress" data-en=', 'id="uploadAddress" disabled data-en=')
        .replace('Private encrypted upload. Save required details first.', 'Private upload is disabled in this isolated preview.')
        .replace('رفع خاص مشفّر. احفظ البيانات الإلزامية أولًا.', 'رفع الوثائق الخاصة غير مفعّل في نسخة المعاينة المعزولة.');
    }
    const headers = new Headers({
      'content-type': kind === 'HTML' ? 'text/html; charset=utf-8' : kind === 'CSS' ? 'text/css; charset=utf-8' : 'text/javascript; charset=utf-8',
      'cache-control': 'no-store',
      'x-content-type-options': 'nosniff',
      'content-security-policy': "default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; connect-src 'self'; frame-ancestors 'self'; base-uri 'none'; form-action 'self'"
    });
    if (kind === 'HTML') headers.append('set-cookie', csrfCookie());
    return new Response(request.method === 'HEAD' ? null : content, { headers });
  }
  if (path.startsWith('/api/')) return apiRoute(request, env, path, url);
  return null;
}
