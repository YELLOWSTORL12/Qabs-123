import { currentUser } from './auth.mjs';
import { ensureSchema, tenantFor, audit } from './platform.mjs';
import { services, statusLabels, statusLabelsEn } from '../qabs-digital-portal-staging/catalog.mjs';

const formationServices = services.filter(item => item.group === 'company_formation');
const JSON_HEADERS = { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' };
const PAGE_HEADERS = { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-store', 'content-security-policy': "default-src 'none'; style-src 'unsafe-inline'; script-src 'unsafe-inline'; connect-src 'self'; form-action 'self'; base-uri 'none'; frame-ancestors 'none'", 'x-content-type-options': 'nosniff' };
const now = () => new Date().toISOString();
const json = (value, status = 200) => new Response(JSON.stringify(value), { status, headers: JSON_HEADERS });
const escapeHtml = value => String(value).replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;').replaceAll("'","&#39;");
function validPayload(service, input, required) {
  if (!input || typeof input !== 'object' || Array.isArray(input)) return null;
  const allowed = new Set(service.fields.map(field => field[0]));
  if (Object.keys(input).some(key => !allowed.has(key))) return null;
  const output = {};
  for (const [key, label, max, needed] of service.fields) {
    const value = input[key] ?? '';
    if (typeof value !== 'string' || value.length > max || /[\x00-\x08\x0b\x0c\x0e-\x1f]/.test(value)) return null;
    if (required && needed && !value.trim()) return null;
    output[key] = value.trim();
  }
  return output;
}
async function authenticated(request, env) {
  const user = await currentUser(env.DB, request);
  if (!user) return { response: json({ error: 'AUTH_REQUIRED' }, 401) };
  await ensureSchema(env.DB);
  const tenant = await tenantFor(env.DB, user);
  if (!tenant) return { response: json({ error: 'TENANT_UNAVAILABLE' }, 503) };
  return { user, tenant };
}
export async function formationServicesRoute(request, env, url) {
  if (request.method === 'GET' && ['/company-formation', '/recovered-formation/studio/formation'].includes(url.pathname)) {
    const auth = await authenticated(request, env);
    if (auth.response) return auth.response;
    return new Response(formationPage(), { status: 200, headers: PAGE_HEADERS });
  }
  if (!url.pathname.startsWith('/api/formation-services')) return null;
  if (request.method !== 'GET' && request.headers.get('origin') !== new URL(request.url).origin) return json({ error: 'ORIGIN_NOT_ALLOWED' }, 403);
  if (!env.DB) return json({ error: 'DATABASE_UNAVAILABLE' }, 503);
  if (request.method === 'GET' && url.pathname === '/api/formation-services/catalog') {
    return json({ services: formationServices, statusLabels, statusLabelsEn, payments: false, governmentFiling: false });
  }
  const auth = await authenticated(request, env);
  if (auth.response) return auth.response;
  const { user, tenant } = auth;
  if (request.method === 'GET' && url.pathname === '/api/formation-services/requests') {
    const result = await env.DB.prepare("SELECT id,kind,status,payload_json,created_at,updated_at FROM staging_requests WHERE tenant_id=?1 AND created_by=?2 AND kind LIKE 'formation:%' ORDER BY updated_at DESC LIMIT 100").bind(tenant.tenant_id, user.id).all();
    return json({ requests: (result.results || []).map(row => ({ id: row.id, service: row.kind.slice(10), status: row.status, payload: JSON.parse(row.payload_json), createdAt: row.created_at, updatedAt: row.updated_at })) });
  }
  if (request.method === 'POST' && url.pathname === '/api/formation-services/requests') {
    let input;
    try { input = await request.json(); } catch { return json({ error: 'INVALID_JSON' }, 400); }
    const service = formationServices.find(item => item.key === input?.service);
    const payload = service && validPayload(service, input.payload, false);
    if (!service || !payload) return json({ error: 'INVALID_REQUEST' }, 400);
    const id = 'frm_' + crypto.randomUUID().replaceAll('-', '');
    const attemptId = typeof input.attemptId === 'string' && /^[A-Za-z0-9._:-]{8,120}$/.test(input.attemptId) ? input.attemptId : id;
    const timestamp = now();
    const data = { service: service.key, title: service.ar, fields: payload };
    try {
      await env.DB.prepare("INSERT INTO staging_requests (id,tenant_id,created_by,kind,status,payload_json,attempt_id,created_at,updated_at) VALUES (?1,?2,?3,?4,'draft',?5,?6,?7,?7)").bind(id,tenant.tenant_id,user.id,'formation:'+service.key,JSON.stringify(data),attemptId,timestamp).run();
    } catch (error) {
      if (String(error?.message || error).toLowerCase().includes('unique')) {
        const existing = await env.DB.prepare("SELECT id,created_by,kind,status,payload_json,created_at,updated_at FROM staging_requests WHERE tenant_id=?1 AND attempt_id=?2").bind(tenant.tenant_id,attemptId).first();
        if (existing?.created_by === user.id && existing.kind === 'formation:'+service.key && existing.payload_json === JSON.stringify(data)) return json({ request: { id: existing.id, status: existing.status, service: service.key }, replayed: true });
      }
      return json({ error: 'REQUEST_SAVE_FAILED' }, 500);
    }
    await audit(env.DB,tenant.tenant_id,user.id,'formation.request.draft_created','formation_request',id,{service:service.key});
    return json({ request: { id, status: 'draft', service: service.key } }, 201);
  }
  const match = url.pathname.match(/^\/api\/formation-services\/requests\/([^/]+)\/submit$/);
  if (request.method === 'POST' && match) {
    let input;
    try { input = await request.json(); } catch { return json({ error: 'INVALID_JSON' }, 400); }
    const row = await env.DB.prepare("SELECT id,kind,status,payload_json FROM staging_requests WHERE id=?1 AND tenant_id=?2 AND created_by=?3 AND kind LIKE 'formation:%'").bind(match[1],tenant.tenant_id,user.id).first();
    if (!row) return json({ error: 'NOT_FOUND' }, 404);
    if (row.status !== 'draft') return json({ error: 'INVALID_TRANSITION' }, 409);
    const service = formationServices.find(item => item.key === row.kind.slice(10));
    const fields = service && validPayload(service,input?.payload,true);
    if (!service || !fields) return json({ error: 'REQUIRED_FIELDS_MISSING' }, 400);
    const data = { service: service.key, title: service.ar, fields };
    const timestamp = now();
    const update = await env.DB.prepare("UPDATE staging_requests SET payload_json=?1,status='submitted',updated_at=?2 WHERE id=?3 AND tenant_id=?4 AND created_by=?5 AND status='draft'").bind(JSON.stringify(data),timestamp,row.id,tenant.tenant_id,user.id).run();
    if (update.meta?.changes !== 1) return json({ error: 'INVALID_TRANSITION' }, 409);
    await audit(env.DB,tenant.tenant_id,user.id,'formation.request.submitted','formation_request',row.id,{service:service.key,externalActionPerformed:false,paymentCollected:false});
    return json({ request: { id: row.id, status: 'submitted', service: service.key }, paymentCollected: false, governmentFiling: false });
  }
  return json({ error: 'NOT_FOUND' }, 404);
}
function formationPage() {
  return `<!doctype html><html lang="ar" dir="rtl"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>مركز تأسيس الشركات | قبس</title><style>
:root{--navy:#081b36;--gold:#c99b3b;--ink:#172337;--muted:#64748b;--line:#e5eaf0;--paper:#f5f7fa}*{box-sizing:border-box}body{margin:0;background:var(--paper);color:var(--ink);font-family:Arial,"Noto Sans Arabic",sans-serif}.top{background:var(--navy);color:#fff;padding:18px clamp(18px,5vw,70px);display:flex;justify-content:space-between;align-items:center}.top a{color:#f6d88c}.wrap{max-width:1100px;margin:auto;padding:32px 18px 70px}h1,h2{color:var(--navy)}.muted{color:var(--muted);line-height:1.8}.grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(230px,1fr));gap:14px;margin:24px 0}.card{background:white;border:1px solid var(--line);border-radius:16px;padding:18px}.card h3{margin:0 0 8px;color:var(--navy)}button,a.btn{border:0;border-radius:10px;background:var(--navy);color:#fff;padding:11px 15px;font-weight:700;text-decoration:none;cursor:pointer;display:inline-block}.secondary{background:#eef2f6!important;color:var(--navy)!important}.field{display:block;margin:14px 0}.field span{display:block;font-weight:700;margin-bottom:6px}.field input,.field textarea{width:100%;padding:12px;border:1px solid #cbd5e1;border-radius:9px;font:inherit}.notice{padding:12px;background:#fff6df;border:1px solid #ead49c;border-radius:10px;margin:16px 0}.hidden{display:none}.actions{display:flex;gap:10px;flex-wrap:wrap;margin-top:18px}small{color:var(--muted)} </style></head><body><header class="top"><strong>قبس الرقمية · مركز تأسيس الشركات</strong><a href="/workspace">العودة لمساحة العمل</a></header><main class="wrap"><p class="muted">اختر الخدمة لفتح نموذجها وتقديم طلبك ومتابعته من حسابك.</p><section id="catalog" class="grid"></section><section id="form" class="card hidden"><button id="back" class="secondary" type="button">العودة للخدمات</button><h2 id="title"></h2><p id="scope" class="muted"></p><p id="requirements" class="muted"></p><form id="serviceForm"></form><div class="actions"><button id="save" type="button">حفظ كمسودة</button><button id="submit" type="button">إرسال للمراجعة</button></div><p id="notice" class="notice" role="status">لا يوجد دفع أو تقديم حكومي تلقائي في هذه البيئة.</p></section><section class="card"><h2>طلباتي</h2><div id="requests" class="muted">جارٍ التحميل…</div></section></main><script>
(async()=>{const $=s=>document.querySelector(s),catalog=$('#catalog'),form=$('#form'),formEl=$('#serviceForm');let items=[],selected=null,currentDraft=null;const api=async(path,options={})=>{const headers={'content-type':'application/json',...(options.headers||{})};if(options.method&&!['GET','HEAD','OPTIONS'].includes(options.method.toUpperCase())){const c=await fetch('/api/auth/csrf',{credentials:'same-origin'}),v=await c.json();if(!c.ok||!v.csrfToken)throw Error('CSRF_UNAVAILABLE');headers['x-csrf-token']=v.csrfToken}const r=await fetch(path,{...options,credentials:'same-origin',headers});const b=await r.json();if(!r.ok)throw Error(b.error||'تعذر إتمام الطلب');return b};const text=(tag,value,cls)=>{const e=document.createElement(tag);e.textContent=value;if(cls)e.className=cls;return e};function drawFields(data={}){formEl.replaceChildren();for(const [key,label,max,required,labelEn] of selected.fields){const wrap=text('label','', 'field'),caption=text('span',label+(required?' *':'')),input=max>400?document.createElement('textarea'):document.createElement('input');input.name=key;input.maxLength=max;input.required=required;input.value=data[key]||'';wrap.append(caption,input);formEl.append(wrap)}}function payload(){return Object.fromEntries([...formEl.elements].filter(e=>e.name).map(e=>[e.name,e.value]))}async function loadRequests(){const r=await api('/api/formation-services/requests');$('#requests').replaceChildren();if(!r.requests.length){$('#requests').append(text('p','لا توجد طلبات بعد.'));return}for(const x of r.requests){const box=text('div',x.payload.title+' · '+x.status,'card');box.append(text('small',x.id));$('#requests').append(box)}}function showService(s){selected=s;currentDraft=null;$('#title').textContent=s.ar;$('#scope').textContent=s.scope;$('#requirements').textContent=s.requirements;drawFields();catalog.classList.add('hidden');form.classList.remove('hidden')}$('#back').onclick=()=>{form.classList.add('hidden');catalog.classList.remove('hidden')};$('#save').onclick=async()=>{try{const r=await api('/api/formation-services/requests',{method:'POST',body:JSON.stringify({service:selected.key,payload:payload()})});currentDraft=r.request.id;$('#notice').textContent='تم حفظ المسودة.';await loadRequests()}catch(e){$('#notice').textContent=e.message}};$('#submit').onclick=async()=>{try{if(!currentDraft){const r=await api('/api/formation-services/requests',{method:'POST',body:JSON.stringify({service:selected.key,payload:payload()})});currentDraft=r.request.id}const r=await api('/api/formation-services/requests/'+encodeURIComponent(currentDraft)+'/submit',{method:'POST',body:JSON.stringify({payload:payload()})});$('#notice').textContent='تم إرسال الطلب للمراجعة. لا يوجد تحصيل مالي أو تقديم حكومي.';await loadRequests()}catch(e){$('#notice').textContent=e.message}};try{const r=await api('/api/formation-services/catalog');items=r.services;for(const s of items){const card=text('article','','card');card.append(text('h3',s.ar),text('p',s.scope,'muted'));const b=text('button','عرض الخدمة');b.type='button';b.onclick=()=>showService(s);card.append(b);catalog.append(card)}await loadRequests()}catch(e){catalog.append(text('p','تعذر تحميل الخدمات: '+e.message))}})();</script></body></html>`;
}
