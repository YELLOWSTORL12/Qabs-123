const HOST = 'qabs-portal-ui-preview-20261204.httpsstagingqabs1store.workers.dev';
const ORIGIN = `https://${HOST}`;
const COOKIE = '__Host-qabs_preview_guest';
const TTL = 7 * 24 * 60 * 60 * 1000;
const json = (data, status = 200, extra = {}) => new Response(JSON.stringify(data), {status, headers: {'Content-Type':'application/json; charset=utf-8', 'Cache-Control':'no-store', 'X-Content-Type-Options':'nosniff', ...extra}});
const hash = async value => Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',new TextEncoder().encode(value))), n=>n.toString(16).padStart(2,'0')).join('');
const tokenFrom = request => {
  const values = (request.headers.get('cookie') || '').split(';').map(x=>x.trim()).filter(x=>x.startsWith(COOKIE+'='));
  if (values.length !== 1) return null;
  const token = values[0].slice(COOKIE.length+1);
  return /^[a-f0-9]{64}$/.test(token) ? token : null;
};
const text = (v,max) => typeof v === 'string' && v.trim().length > 0 && v.trim().length <= max;
const id = v => typeof v === 'string' && /^[a-f0-9-]{36}$/.test(v);
const exact = (o,keys) => !!o && typeof o==='object' && !Array.isArray(o) && Object.keys(o).length===keys.length && keys.every(k=>Object.hasOwn(o,k));
const fields = (o,required,optional=[]) => !!o && typeof o==='object' && !Array.isArray(o) && required.every(k=>Object.hasOwn(o,k)) && Object.keys(o).every(k=>[...required,...optional].includes(k));
const count = (v,max) => Number.isSafeInteger(v) && v>=0 && v<=max;
const draftSingles = {
  kind:['متجر إلكتروني','موقع تعريفي','متجر وموقع','موقع إعلاني'],
  design:['قالب جاهز','إنشاء بالذكاء الاصطناعي','رفع قالب','أختار لاحقًا'],
  domain:['لدي نطاق','أحتاج نطاقًا','نطاق فرعي','لاحقًا'],
  currency:['SAR','USD','AED','YER'],
};
const draftMultiples = {
  products:['منتجات ملموسة','منتجات رقمية','دروبشيبنغ','خدمات'],
  sources:['Alibaba','1688','SHEIN','إضافة يدوية'],
  payment:['بوابة قبس','محفظة قبس','بوابة دفع أخرى','أقرر لاحقًا'],
  shipping:['DHL','Aramex','FedEx','شركة أخرى'],
};
const validSetupDraft = value => {
  const names=['schemaVersion','name','description','designNotes','country',...Object.keys(draftSingles),...Object.keys(draftMultiples)];
  if (!exact(value,names) || value.schemaVersion!==1 || !text(value.name,100)) return false;
  for (const [key,limit] of Object.entries({description:1200,designNotes:1200,country:100})) if(typeof value[key]!=='string' || value[key].length>limit) return false;
  for (const [key,allowed] of Object.entries(draftSingles)) if(value[key]!==null && !allowed.includes(value[key])) return false;
  for (const [key,allowed] of Object.entries(draftMultiples)) {
    const list=value[key];
    if(!Array.isArray(list) || list.length>allowed.length || new Set(list).size!==list.length || list.some(v=>!allowed.includes(v))) return false;
  }
  return true;
};
export function validGuestWorkspace(value) {
  if (!exact(value,['stores']) || !Array.isArray(value.stores) || value.stores.length>3) return false;
  const seen=new Set();
  for (const store of value.stores) {
    if (!fields(store,['id','name','country','currency','products'],['orders','setupDraft','templateId','categories']) || (store.templateId!==undefined && !['tpl_luxury_royal','tpl_aqua_modern','tpl_minimal_fashion','tpl_tech_dark','tpl_specialty_cafe'].includes(store.templateId)) || (store.setupDraft!==undefined && !validSetupDraft(store.setupDraft)) || !id(store.id) || seen.has(store.id) || !text(store.name,100) || !text(store.country,80) || !['SAR','USD','AED','YER'].includes(store.currency) || !Array.isArray(store.products) || store.products.length>40 || (store.orders!==undefined && (!Array.isArray(store.orders) || store.orders.length>30))) return false;
    seen.add(store.id);
    if (store.categories!==undefined && (!Array.isArray(store.categories) || store.categories.length>30)) return false;
    const categoryIds=new Set(), categoryNames=new Set();
    for (const category of store.categories || []) {
      if (!exact(category,['id','name']) || !id(category.id) || seen.has(category.id) || !text(category.name,60) || categoryNames.has(category.name.trim().toLowerCase())) return false;
      seen.add(category.id); categoryIds.add(category.id); categoryNames.add(category.name.trim().toLowerCase());
    }
    for (const product of store.products) {
      if (!fields(product,['id','name','priceMinor'],['quantity','categoryId']) || !id(product.id) || seen.has(product.id) || !text(product.name,100) || !count(product.priceMinor,100000000) || (product.quantity!==undefined && !count(product.quantity,99999)) || (product.categoryId!==undefined && !categoryIds.has(product.categoryId))) return false;
      seen.add(product.id);
    }
    for (const order of store.orders || []) {
      if (!exact(order,['id','productId','productName','quantity','unitPriceMinor','status','createdAt']) || !id(order.id) || seen.has(order.id) || !id(order.productId) || !text(order.productName,100) || !Number.isSafeInteger(order.quantity) || order.quantity<1 || order.quantity>99999 || !count(order.unitPriceMinor,100000000) || !['new','processing','completed','cancelled'].includes(order.status) || typeof order.createdAt!=='string' || !/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}\.\d{3}Z$/.test(order.createdAt)) return false;
      seen.add(order.id);
    }
  }
  return true;
}
async function readBody(request) {
  const length = Number(request.headers.get('content-length') || 0);
  if (length > 48000) throw new Error('body_too_large');
  if (!request.body) throw new Error('invalid_body');
  const reader = request.body.getReader(); let bytes=0; const chunks=[];
  for (;;) { const {value,done}=await reader.read(); if(done) break; bytes+=value.byteLength; if(bytes>48000) { await reader.cancel(); throw new Error('body_too_large'); } chunks.push(value); }
  const all=new Uint8Array(bytes); let pos=0; for(const c of chunks){all.set(c,pos);pos+=c.byteLength;}
  return JSON.parse(new TextDecoder().decode(all));
}
export async function handleGuestPreview(request, env) {
  const url = new URL(request.url);
  if (!url.pathname.startsWith('/preview-guest/')) return null;
  if (url.protocol !== 'https:' || url.hostname !== HOST || env.APP_ENV !== 'preview' || env.APP_ORIGIN !== ORIGIN || !env.DB) return json({error:'not_found'},404);
  if (!['/preview-guest/session','/preview-guest/workspace'].includes(url.pathname)) return json({error:'not_found'},404);
  if (request.method !== 'GET' && request.headers.get('origin') !== ORIGIN) return json({error:'origin_forbidden'},403);
  let token=tokenFrom(request); let row=token ? await env.DB.prepare('SELECT token_hash,data_json,revision,expires_at,last_write_ms FROM qabs_guest_preview_workspaces WHERE token_hash=? AND expires_at>?').bind(await hash(token),Date.now()).first() : null;
  if (url.pathname === '/preview-guest/session' && request.method === 'POST') {
    if (row) return json({workspace:JSON.parse(row.data_json),revision:row.revision,expiresAt:row.expires_at});
    const ip = request.headers.get('cf-connecting-ip');
    if (!ip || typeof env.ACCOUNT_SECURITY_KEY !== 'string' || !env.ACCOUNT_SECURITY_KEY) return json({error:'preview_unavailable'},503);
    const hmacKey=await crypto.subtle.importKey('raw',new TextEncoder().encode(env.ACCOUNT_SECURITY_KEY),{name:'HMAC',hash:'SHA-256'},false,['sign']);
    const ipHash=Array.from(new Uint8Array(await crypto.subtle.sign('HMAC',hmacKey,new TextEncoder().encode(ip))),n=>n.toString(16).padStart(2,'0')).join('');
    const raw=crypto.getRandomValues(new Uint8Array(32)); token=Array.from(raw,n=>n.toString(16).padStart(2,'0')).join('');
    const created=Date.now();
    await env.DB.prepare('DELETE FROM qabs_guest_preview_workspaces WHERE expires_at<=?').bind(created).run();
    const inserted=await env.DB.prepare("INSERT INTO qabs_guest_preview_workspaces(token_hash,ip_hash,data_json,revision,expires_at,last_write_ms) SELECT ?,?,?,0,?,0 WHERE (SELECT COUNT(*) FROM qabs_guest_preview_workspaces)<200 AND (SELECT COUNT(*) FROM qabs_guest_preview_workspaces WHERE ip_hash=?)<5 RETURNING revision").bind(await hash(token),ipHash,'{\"stores\":[]}',created+TTL,ipHash).first();
    if(!inserted) return json({error:'preview_capacity_reached'},503);
    return json({workspace:{stores:[]},revision:0,expiresAt:created+TTL},201,{'Set-Cookie':`${COOKIE}=${token}; Path=/; Secure; HttpOnly; SameSite=Strict; Max-Age=604800`});
  }
  if (url.pathname==='/preview-guest/session' && request.method==='DELETE') {
    if(row) await env.DB.prepare('DELETE FROM qabs_guest_preview_workspaces WHERE token_hash=?').bind(row.token_hash).run();
    return json({deleted:true},200,{'Set-Cookie':`${COOKIE}=; Path=/; Secure; HttpOnly; SameSite=Strict; Max-Age=0`});
  }
  if (!row) return json({error:'preview_session_required'},401);
  if (url.pathname==='/preview-guest/workspace' && request.method==='GET') return json({workspace:JSON.parse(row.data_json),revision:row.revision,expiresAt:row.expires_at});
  if (url.pathname==='/preview-guest/workspace' && request.method==='PUT') {
    if (!(request.headers.get('content-type') || '').toLowerCase().startsWith('application/json')) return json({error:'invalid_content_type'},415);
    let body; try { body=await readBody(request); } catch { return json({error:'invalid_body'},400); }
    if (!exact(body,['revision','workspace']) || !Number.isSafeInteger(body.revision) || body.revision<0 || !validGuestWorkspace(body.workspace)) return json({error:'invalid_workspace'},400);
    if (row.revision!==body.revision) return json({error:'workspace_changed'},409);
    const stamp=Date.now();
    const updated=await env.DB.prepare('UPDATE qabs_guest_preview_workspaces SET data_json=?,revision=revision+1,last_write_ms=? WHERE token_hash=? AND revision=? AND expires_at>? AND last_write_ms<=? RETURNING revision,expires_at').bind(JSON.stringify(body.workspace),stamp,row.token_hash,body.revision,stamp,stamp-500).first();
    if(!updated) return json({error:'workspace_changed_or_rate_limited'},409);
    return json({workspace:body.workspace,revision:updated.revision,expiresAt:updated.expires_at});
  }
  return json({error:'method_not_allowed'},405);
}
