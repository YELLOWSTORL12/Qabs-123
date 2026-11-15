import test from 'node:test';
import assert from 'node:assert/strict';
import { DatabaseSync } from 'node:sqlite';
import worker from '../staging-worker/entrypoint.mjs';
import { EXPECTED_D1_NAME, EXPECTED_D1_UUID, EXPECTED_R2_BUCKET } from '../staging-worker/manifest-guard.mjs';

// In-memory SQLite and R2 stand-ins: no Cloudflare account, external calls or real data.
function harness() {
  const sql = new DatabaseSync(':memory:'); sql.exec('PRAGMA foreign_keys=ON');
  function statement(q, args = []) { return {
    bind(...next) { return statement(q, next); },
    async run() { const r = sql.prepare(q).run(...args); return {success:true,meta:{changes:Number(r.changes)}}; },
    async first() { return sql.prepare(q).get(...args) ?? null; },
    async all() { return {success:true,results:sql.prepare(q).all(...args)}; },
    q,args
  }; }
  const db={ prepare(q){return statement(q)}, async batch(items){ sql.exec('BEGIN'); try {const out=[];for(const i of items){const q=sql.prepare(i.q);if(/^\s*SELECT/i.test(i.q))out.push({results:q.all(...i.args)});else{const r=q.run(...i.args);out.push({success:true,meta:{changes:Number(r.changes)}})}}sql.exec('COMMIT');return out;}catch(e){sql.exec('ROLLBACK');throw e;} } };
  const objects=new Map(); const bucket={async put(k,v){objects.set(k,Buffer.from(v));},async get(k){let v=objects.get(k);return v?{body:new Blob([v]).stream()}:null;}};
  const env={DB:db,ARTIFACTS:bucket,QABS_STAGING_ENV:'staging',QABS_STAGING_D1_UUID:EXPECTED_D1_UUID,QABS_STAGING_D1_NAME:EXPECTED_D1_NAME,QABS_STAGING_R2_BUCKET:EXPECTED_R2_BUCKET};
  async function call(path,{method='GET',cookie,body,origin='https://staging.test',headers={}}={}) {if(cookie)headers.cookie=cookie;if(origin!==null)headers.origin=origin;headers['cf-connecting-ip'] ||= '198.51.100.10';if(body && !(body instanceof FormData)){headers['content-type']='application/json';body=JSON.stringify(body)}const r=await worker.fetch(new Request('https://staging.test'+path,{method,headers,body}),env);const raw=await r.text();let data;try{data=JSON.parse(raw)}catch{data=raw}return {status:r.status,data,cookie:r.headers.get('set-cookie')?.split(';')[0],headers:r.headers};}
  return {sql,db,env,call,objects};
}

const password=crypto.randomUUID()+crypto.randomUUID();
async function signup(h,email,extra={}) {let r=await h.call('/api/auth/signup',{method:'POST',body:{email,password,fullName:'Synthetic Test User',...extra}});assert.equal(r.status,200);return r;}
async function me(h,cookie){let r=await h.call('/api/platform/me',{cookie});assert.equal(r.status,200);return r.data;}

test('signup ignores role injection, sessions work and logout revokes',async()=>{const h=harness();const a=await signup(h,'customer-a@example.test',{role:'super_admin'});assert.equal(a.data.user.role,'customer');assert.equal((await h.call('/api/platform/admin/summary',{cookie:a.cookie})).status,403);assert.equal((await h.call('/api/auth/login',{method:'POST',body:{email:'customer-a@example.test',password:'bad-password-000'}})).status,401);const login=await h.call('/api/auth/login',{method:'POST',body:{email:'customer-a@example.test',password}});assert.equal(login.status,200);assert.equal((await h.call('/api/auth/me',{cookie:login.cookie})).data.user.role,'customer');assert.equal((await h.call('/api/auth/logout',{method:'POST',cookie:login.cookie})).status,200);assert.equal((await h.call('/api/platform/me',{cookie:login.cookie})).status,401);assert.equal((await h.call('/api/platform/me')).status,401)});

test('requests reject cross-tenant access and duplicate keys with changed content',async()=>{const h=harness();const a=await signup(h,'a@example.test'),b=await signup(h,'b@example.test');await me(h,a.cookie);await me(h,b.cookie);const create={kind:'formation',attempt_id:'synthetic-attempt-1',payload:{name:'Synthetic'}};const first=await h.call('/api/platform/requests',{method:'POST',cookie:a.cookie,body:create});assert.equal(first.status,201);assert.equal(first.data.request.status,'submitted');const replay=await h.call('/api/platform/requests',{method:'POST',cookie:a.cookie,body:create});assert.equal(replay.status,200);assert.equal(replay.data.request.id,first.data.request.id);const conflict=await h.call('/api/platform/requests',{method:'POST',cookie:a.cookie,body:{...create,payload:{name:'Different'}}});assert.equal(conflict.status,409);const id=first.data.request.id;assert.equal((await h.call('/api/platform/requests/'+id,{cookie:b.cookie})).status,404);assert.equal((await h.call('/api/platform/requests/'+id+'/status',{method:'POST',cookie:a.cookie,body:{status:'approved'}})).status,403);assert.equal((await h.call('/api/platform/requests/'+id+'/messages',{method:'POST',cookie:b.cookie,body:{body:'synthetic'}})).status,404);assert.ok([403,404].includes((await h.call('/api/platform/requests/'+id+'/status',{method:'POST',cookie:b.cookie,body:{status:'approved'}})).status));assert.equal(h.sql.prepare('SELECT COUNT(*) AS n FROM staging_requests').get().n,1);assert.equal(h.sql.prepare("SELECT COUNT(*) AS n FROM staging_audit_events WHERE action='request.created'").get().n,1)});

test('request and audit persist atomically when audit fails',async()=>{const h=harness();const a=await signup(h,'a@example.test');await me(h,a.cookie);h.sql.exec("CREATE TRIGGER fail_req_audit BEFORE INSERT ON staging_audit_events WHEN NEW.action='request.created' BEGIN SELECT RAISE(ABORT,'synthetic audit failure'); END");const r=await h.call('/api/platform/requests',{method:'POST',cookie:a.cookie,body:{kind:'formation',attempt_id:'synthetic-attempt-2',payload:{test:true}}});assert.equal(r.status,500);assert.equal(h.sql.prepare('SELECT COUNT(*) AS n FROM staging_requests').get().n,0)});

test('customer cannot list tenant staff or escalate via staff API',async()=>{const h=harness();const a=await signup(h,'a@example.test');await me(h,a.cookie);assert.equal((await h.call('/api/platform/staff',{cookie:a.cookie})).status,403);assert.equal((await h.call('/api/platform/staff',{method:'POST',cookie:a.cookie,body:{email:'a@example.test',role:'admin'}})).status,403)});

test('private synthetic document access is tenant scoped and download is nosniff',async()=>{const h=harness();const a=await signup(h,'a@example.test'),b=await signup(h,'b@example.test');await me(h,a.cookie);await me(h,b.cookie);const form=new FormData();form.append('file',new Blob(['synthetic only'],{type:'text/plain'}),'test.txt');const up=await h.call('/api/platform/documents',{method:'POST',cookie:a.cookie,body:form});assert.equal(up.status,201);const path='/api/platform/documents/'+up.data.document.id;const own=await h.call(path,{cookie:a.cookie});assert.equal(own.status,200);assert.equal(own.data,'synthetic only');assert.equal(own.headers.get('x-content-type-options'),'nosniff');assert.equal((await h.call(path,{cookie:b.cookie})).status,404);assert.equal((await h.call(path)).status,401)});

test('cross-origin and missing-origin auth writes are rejected',async()=>{const h=harness();let r=await h.call('/api/auth/signup',{method:'POST',origin:'https://other.example',body:{email:'a@example.test',password}});assert.equal(r.status,403);r=await h.call('/api/auth/signup',{method:'POST',origin:null,body:{email:'b@example.test',password}});assert.equal(r.status,403)});

test('login rate limit blocks the sixth attempt in a 15-minute window',async()=>{const h=harness();for(let i=0;i<5;i++){const r=await h.call('/api/auth/login',{method:'POST',body:{email:'limited@example.test',password}});assert.equal(r.status,401)}const blocked=await h.call('/api/auth/login',{method:'POST',body:{email:'limited@example.test',password}});assert.equal(blocked.status,429);assert.ok(Number(blocked.headers.get('retry-after'))>0);});

test('request message history is readable only within its tenant',async()=>{
  const h=harness();
  const a=await signup(h,'messages-a@example.test');
  const b=await signup(h,'messages-b@example.test');
  await me(h,a.cookie); await me(h,b.cookie);
  const created=await h.call('/api/platform/requests',{method:'POST',cookie:a.cookie,body:{kind:'formation',attempt_id:'messages-attempt-1',payload:{synthetic:true}}});
  assert.equal(created.status,201);
  const id=created.data.request.id;
  await new Promise(resolve=>setTimeout(resolve,5));
  const posted=await h.call('/api/platform/requests/'+id+'/messages',{method:'POST',cookie:a.cookie,body:{body:'Synthetic message history'}});
  assert.equal(posted.status,201);
  const requestActivity=h.sql.prepare('SELECT updated_at FROM staging_requests WHERE id=?').get(id);
  assert.ok(requestActivity.updated_at >= posted.data.message.createdAt);
  const messageAudit=h.sql.prepare("SELECT metadata_json FROM staging_audit_events WHERE action='request.message.created' AND resource_id=?").get(id);
  assert.ok(messageAudit);
  assert.equal(JSON.parse(messageAudit.metadata_json).messageId,posted.data.message.id);
  const history=await h.call('/api/platform/requests/'+id+'/messages',{cookie:a.cookie});
  assert.equal(history.status,200);
  assert.equal(history.data.messages.length,1);
  assert.equal(history.data.messages[0].body,'Synthetic message history');
  const activity=await h.call('/api/platform/requests/'+id+'/activity',{cookie:a.cookie});
  assert.equal(activity.status,200);
  assert.deepEqual(activity.data.events.map(event=>event.type),['created','message']);
  assert.equal((await h.call('/api/platform/requests/'+id+'/activity',{cookie:b.cookie})).status,404);
  assert.equal((await h.call('/api/platform/requests/'+id+'/messages',{cookie:b.cookie})).status,404);
  assert.equal((await h.call('/api/platform/requests/not-a-request/messages',{cookie:a.cookie})).status,404);
});


test('admin request inbox is role-gated, status-filtered and tenant-scoped',async()=>{
  const h=harness();
  const admin=await signup(h,'ops@example.test');
  const customer=await signup(h,'customer@example.test');
  await me(h,admin.cookie); await me(h,customer.cookie);
  const adminTenant=h.sql.prepare('SELECT tenant_id FROM staging_tenant_members WHERE user_id=(SELECT id FROM staging_users WHERE email=?)').get('ops@example.test').tenant_id;
  h.sql.prepare("UPDATE staging_tenant_members SET role='operations' WHERE user_id=(SELECT id FROM staging_users WHERE email=?)").run('ops@example.test');
  const own=await h.call('/api/platform/requests',{method:'POST',cookie:admin.cookie,body:{kind:'formation',attempt_id:'admin-inbox-own-1',payload:{synthetic:true}}});
  assert.equal(own.status,201);
  const foreign=await h.call('/api/platform/requests',{method:'POST',cookie:customer.cookie,body:{kind:'support',attempt_id:'admin-inbox-foreign-1',payload:{synthetic:true}}});
  assert.equal(foreign.status,201);
  const inbox=await h.call('/api/platform/admin/requests',{cookie:admin.cookie});
  assert.equal(inbox.status,200);
  assert.equal(inbox.data.requests.length,1);
  assert.equal(inbox.data.requests[0].id,own.data.request.id);
  assert.equal(inbox.data.requests[0].requesterEmail,'ops@example.test');
  const filtered=await h.call('/api/platform/admin/requests?status=submitted',{cookie:admin.cookie});
  assert.equal(filtered.status,200);
  assert.equal(filtered.data.requests.length,1);
  assert.equal((await h.call('/api/platform/admin/requests?status=unknown',{cookie:admin.cookie})).status,400);
  assert.equal((await h.call('/api/platform/admin/requests',{cookie:customer.cookie})).status,403);
  const updated=await h.call('/api/platform/requests/'+own.data.request.id+'/status',{method:'POST',cookie:admin.cookie,body:{status:'in_review'}});
  assert.equal(updated.status,200);
  assert.equal(updated.data.request.status,'in_review');
  const statusAudit=h.sql.prepare("SELECT metadata_json FROM staging_audit_events WHERE action='request.status.updated' AND resource_id=?").get(own.data.request.id);
  assert.deepEqual(JSON.parse(statusAudit.metadata_json),{from:'submitted',to:'in_review'});
  const otherTenant=await h.call('/api/platform/requests/'+foreign.data.request.id+'/status',{method:'POST',cookie:admin.cookie,body:{status:'approved'}});
  assert.equal(otherTenant.status,404);
  assert.equal(h.sql.prepare('SELECT COUNT(*) AS n FROM staging_requests WHERE tenant_id=?').get(adminTenant).n,1);
});


test('public service inquiries validate input, rate limit and expose only to authorized staff',async()=>{
  const h=harness();
  const base={name:'Synthetic Customer',email:'customer@example.test',service:'formation',details:'Synthetic inquiry details',consent:true};
  const created=await h.call('/api/public/inquiries',{method:'POST',body:base});
  assert.equal(created.status,201);
  assert.equal(created.data.inquiry.status,'new');
  assert.equal(h.sql.prepare('SELECT COUNT(*) AS n FROM staging_public_inquiries').get().n,1);
  const invalid=await h.call('/api/public/inquiries',{method:'POST',body:{...base,consent:false}});
  assert.equal(invalid.status,400);
  const noOrigin=await h.call('/api/public/inquiries',{method:'POST',origin:null,body:base});
  assert.equal(noOrigin.status,403);
  for(let i=0;i<4;i++) await h.call('/api/public/inquiries',{method:'POST',body:{...base,email:'repeat@example.test'}});
  const blocked=await h.call('/api/public/inquiries',{method:'POST',body:base});
  assert.equal(blocked.status,429);
  const customer=await signup(h,'inquiry-customer@example.test');
  const ordinary=await signup(h,'ordinary-customer@example.test');
  await me(h,customer.cookie); await me(h,ordinary.cookie);
  assert.equal((await h.call('/api/platform/admin/inquiries',{cookie:customer.cookie})).status,403);
  h.sql.prepare("UPDATE staging_users SET role='super_admin' WHERE email=?").run('inquiry-customer@example.test');
  const staff=await h.call('/api/platform/admin/inquiries',{cookie:customer.cookie});
  assert.equal(staff.status,200);
  assert.equal(staff.data.inquiries.length,5);
  assert.ok(staff.data.inquiries.some(i=>i.email==='customer@example.test'));
  const inquiryId=staff.data.inquiries.find(i=>i.email==='customer@example.test').id;
  assert.equal((await h.call('/api/platform/admin/inquiries/'+inquiryId+'/status',{method:'POST',cookie:ordinary.cookie,body:{status:'contacted'}})).status,403);
  const changed=await h.call('/api/platform/admin/inquiries/'+inquiryId+'/status',{method:'POST',cookie:customer.cookie,body:{status:'contacted'}});
  assert.equal(changed.status,200);
  assert.equal(changed.data.inquiry.status,'contacted');
  const auditRow=h.sql.prepare("SELECT metadata_json FROM staging_audit_events WHERE action='public_inquiry.status.updated' AND resource_id=?").get(inquiryId);
  assert.deepEqual(JSON.parse(auditRow.metadata_json),{from:'new',to:'contacted'});
  assert.equal((await h.call('/api/platform/admin/inquiries/'+inquiryId+'/status',{method:'POST',cookie:customer.cookie,body:{status:'invalid'}})).status,400);
  assert.equal((await h.call('/api/platform/admin/inquiries/not-found/status',{method:'POST',cookie:customer.cookie,body:{status:'closed'}})).status,404);
});


test('store product edits and synthetic order status changes are tenant-scoped and audited',async()=>{
  const h=harness();
  const a=await signup(h,'store-owner@example.test');
  const b=await signup(h,'other-store@example.test');
  await me(h,a.cookie); await me(h,b.cookie);
  const createdStore=await h.call('/api/platform/stores',{method:'POST',cookie:a.cookie,body:{name:'Synthetic Store',slug:'synthetic-store'}});
  assert.equal(createdStore.status,201);
  const storeId=createdStore.data.store.id;
  const createdProduct=await h.call('/api/platform/stores/'+storeId+'/products',{method:'POST',cookie:a.cookie,body:{name:'Test item',sku:'TEST-001',price_cents:1299,stock:5}});
  assert.equal(createdProduct.status,201);
  const productId=createdProduct.data.product.id;
  const edited=await h.call('/api/platform/stores/'+storeId+'/products/'+productId,{method:'PATCH',cookie:a.cookie,body:{name:'Updated test item',sku:'TEST-001',price_cents:1599,stock:8}});
  assert.equal(edited.status,200);
  assert.equal(edited.data.product.name,'Updated test item');
  assert.equal(edited.data.product.priceCents,1599);
  assert.equal(edited.data.product.stock,8);
  assert.equal((await h.call('/api/platform/stores/'+storeId+'/products/'+productId,{method:'PATCH',cookie:a.cookie,body:{stock:-1}})).status,400);
  assert.equal((await h.call('/api/platform/stores/'+storeId+'/products/'+productId,{method:'PATCH',cookie:b.cookie,body:{stock:9}})).status,404);
  const productAudit=h.sql.prepare("SELECT metadata_json FROM staging_audit_events WHERE action='product.updated' AND resource_id=?").get(productId);
  assert.equal(JSON.parse(productAudit.metadata_json).storeId,storeId);
  const createdOrder=await h.call('/api/platform/stores/'+storeId+'/orders',{method:'POST',cookie:a.cookie,body:{total_cents:1599,currency:'USD',payload:{synthetic:true}}});
  assert.equal(createdOrder.status,201);
  assert.equal(createdOrder.data.paymentEnabled,false);
  const orderId=createdOrder.data.order.id;
  const status=await h.call('/api/platform/stores/'+storeId+'/orders/'+orderId+'/status',{method:'PATCH',cookie:a.cookie,body:{status:'reviewing'}});
  assert.equal(status.status,200);
  assert.equal(status.data.order.status,'reviewing');
  assert.equal(status.data.paymentEnabled,false);
  assert.equal(status.data.fulfillmentEnabled,false);
  assert.equal((await h.call('/api/platform/stores/'+storeId+'/orders/'+orderId+'/status',{method:'PATCH',cookie:a.cookie,body:{status:'fulfilled'}})).status,400);
  assert.equal((await h.call('/api/platform/stores/'+storeId+'/orders/'+orderId+'/status',{method:'PATCH',cookie:b.cookie,body:{status:'cancelled'}})).status,404);
  const orderAudit=h.sql.prepare("SELECT metadata_json FROM staging_audit_events WHERE action='order.status.updated' AND resource_id=?").get(orderId);
  assert.deepEqual(JSON.parse(orderAudit.metadata_json),{from:'pending',to:'reviewing',storeId,synthetic:true});
});


test('storefront draft settings are validated, tenant-scoped and audited without publishing',async()=>{
  const h=harness();
  const a=await signup(h,'settings-owner@example.test');
  const b=await signup(h,'settings-other@example.test');
  await me(h,a.cookie); await me(h,b.cookie);
  const created=await h.call('/api/platform/stores',{method:'POST',cookie:a.cookie,body:{name:'Settings Store',slug:'settings-store'}});
  assert.equal(created.status,201);
  const storeId=created.data.store.id;
  const initial=await h.call('/api/platform/stores/'+storeId+'/settings',{cookie:a.cookie});
  assert.equal(initial.status,200);
  assert.equal(initial.data.settings.currency,'USD');
  const saved=await h.call('/api/platform/stores/'+storeId+'/settings',{method:'PATCH',cookie:a.cookie,body:{description:'Draft description',contact_email:'hello@example.test',currency:'SAR',locale:'ar',shipping_note:'Draft shipping info',return_policy:'Draft return policy'}});
  assert.equal(saved.status,200);
  assert.equal(saved.data.published,false);
  assert.equal(saved.data.settings.currency,'SAR');
  assert.equal(saved.data.settings.contactEmail,'hello@example.test');
  assert.equal((await h.call('/api/platform/stores/'+storeId+'/settings',{method:'PATCH',cookie:a.cookie,body:{currency:'INVALID'}})).status,400);
  assert.equal((await h.call('/api/platform/stores/'+storeId+'/settings',{method:'PATCH',cookie:b.cookie,body:{description:'Cross tenant'}})).status,404);
  const auditRow=h.sql.prepare("SELECT metadata_json FROM staging_audit_events WHERE action='store.settings.updated' AND resource_id=?").get(storeId);
  assert.deepEqual(JSON.parse(auditRow.metadata_json),{currency:'SAR',locale:'ar'});
});


test('store review workflow is role-gated, tenant-scoped and does not publish or activate commerce',async()=>{
  const h=harness();
  const admin=await signup(h,'store-review-admin@example.test');
  const customer=await signup(h,'store-review-customer@example.test');
  await me(h,admin.cookie); await me(h,customer.cookie);
  h.sql.prepare("UPDATE staging_tenant_members SET role='operations' WHERE user_id=(SELECT id FROM staging_users WHERE email=?)").run('store-review-admin@example.test');
  const ownStore=await h.call('/api/platform/stores',{method:'POST',cookie:customer.cookie,body:{name:'Customer draft',slug:'customer-draft'}});
  assert.equal(ownStore.status,201);
  const foreignStore=await h.call('/api/platform/stores',{method:'POST',cookie:admin.cookie,body:{name:'Operations draft',slug:'operations-draft'}});
  assert.equal(foreignStore.status,201);
  const list=await h.call('/api/platform/admin/stores',{cookie:admin.cookie});
  assert.equal(list.status,200);
  assert.equal(list.data.stores.length,1);
  assert.equal(list.data.stores[0].id,foreignStore.data.store.id);
  assert.equal((await h.call('/api/platform/admin/stores',{cookie:customer.cookie})).status,403);
  const approved=await h.call('/api/platform/admin/stores/'+foreignStore.data.store.id+'/status',{method:'POST',cookie:admin.cookie,body:{status:'approved'}});
  assert.equal(approved.status,200);
  assert.equal(approved.data.store.status,'approved');
  assert.equal(approved.data.published,false);
  assert.equal((await h.call('/api/platform/admin/stores/'+ownStore.data.store.id+'/status',{method:'POST',cookie:admin.cookie,body:{status:'approved'}})).status,404);
  assert.equal((await h.call('/api/platform/admin/stores/'+foreignStore.data.store.id+'/status',{method:'POST',cookie:admin.cookie,body:{status:'published'}})).status,400);
  const auditRow=h.sql.prepare("SELECT metadata_json FROM staging_audit_events WHERE action='store.status.updated' AND resource_id=?").get(foreignStore.data.store.id);
  assert.deepEqual(JSON.parse(auditRow.metadata_json),{from:'draft',to:'approved'});
});


test('approved storefront preview exposes only approved store catalog and safe settings',async()=>{
  const h=harness();
  const owner=await signup(h,'public-store-owner@example.test');
  await me(h,owner.cookie);
  const created=await h.call('/api/platform/stores',{method:'POST',cookie:owner.cookie,body:{name:'Public Preview Store',slug:'public-preview-store'}});
  assert.equal(created.status,201);
  const storeId=created.data.store.id;
  const product=await h.call('/api/platform/stores/'+storeId+'/products',{method:'POST',cookie:owner.cookie,body:{name:'Preview item',sku:'PUB-001',price_cents:2599,stock:4}});
  assert.equal(product.status,201);
  assert.equal((await h.call('/api/public/stores/public-preview-store')).status,404);
  await h.call('/api/platform/stores/'+storeId+'/settings',{method:'PATCH',cookie:owner.cookie,body:{description:'Public-facing preview text',contact_email:'shop@example.test',currency:'USD',locale:'en',shipping_note:'Shipping draft',return_policy:'Returns draft'}});
  h.sql.prepare("UPDATE staging_stores SET status='approved' WHERE id=?").run(storeId);
  const response=await h.call('/api/public/stores/public-preview-store');
  assert.equal(response.status,200);
  assert.equal(response.data.store.name,'Public Preview Store');
  assert.equal(response.data.store.description,'Public-facing preview text');
  assert.equal(response.data.products.length,1);
  assert.equal(response.data.products[0].sku,'PUB-001');
  assert.equal(response.data.products[0].priceCents,2599);
  assert.equal(response.data.store.contactEmail,'shop@example.test');
  assert.equal((await h.call('/api/public/stores/not-a-real-store')).status,404);
});
