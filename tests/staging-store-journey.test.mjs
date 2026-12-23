import test from 'node:test';
import assert from 'node:assert/strict';
import worker from '../infrastructure/cloudflare/workers/qabs-isolated-staging-worker-staging/entrypoint.mjs';
import { EXPECTED_D1_NAME, EXPECTED_D1_UUID, EXPECTED_R2_BUCKET } from '../infrastructure/cloudflare/workers/qabs-isolated-staging-worker-staging/manifest-guard.mjs';

// Node 20 (the current CI runtime) has no node:sqlite. Run with Node >= 22.13.
let DatabaseSync;
try { ({ DatabaseSync } = await import('node:sqlite')); } catch { /* Explicitly skipped below. */ }
function memoryD1() {
  const sqlite = new DatabaseSync(':memory:');
  sqlite.exec('PRAGMA foreign_keys=ON');
  class Statement {
    constructor(sql, args=[]) { this.sql=sql; this.args=args; }
    bind(...args) { return new Statement(this.sql,args); }
    async first() { return sqlite.prepare(this.sql).get(...this.args) || null; }
    async all() { return { results: sqlite.prepare(this.sql).all(...this.args) }; }
    async run() { const r=sqlite.prepare(this.sql).run(...this.args); return { meta: { changes: Number(r.changes) } }; }
  }
  return {
    prepare(sql) { return new Statement(sql); },
    async batch(items) {
      sqlite.exec('BEGIN');
      try {
        const results=[];
        for (const s of items) {
          if (/^\s*(SELECT|WITH)\b/i.test(s.sql)) results.push(await s.all());
          else results.push(await s.run());
        }
        sqlite.exec('COMMIT'); return results;
      } catch (error) { sqlite.exec('ROLLBACK'); throw error; }
    },
    close() { sqlite.close(); }
  };
}

test('isolated store journey persists products and prevents cross-tenant access', { skip: !DatabaseSync && 'Requires Node >= 22.13 for node:sqlite; CI Node 20 cannot run this integration test.' }, async t => {
  const db=memoryD1(); t.after(() => db.close());
  const env={ DB:db, ARTIFACTS:{}, QABS_STAGING_ENV:'staging', QABS_STAGING_D1_UUID:EXPECTED_D1_UUID, QABS_STAGING_D1_NAME:EXPECTED_D1_NAME, QABS_STAGING_R2_BUCKET:EXPECTED_R2_BUCKET };
  async function request(path,{ method='GET',cookie,body,origin='https://staging.example' }={}) {
    const headers={}; if(cookie) headers.cookie=cookie;
    if(method !== 'GET') headers.origin=origin;
    if(body) headers['content-type']='application/json';
    const res=await worker.fetch(new Request('https://staging.example'+path,{method,headers,...(body?{body:JSON.stringify(body)}:{})}),env);
    return { status:res.status, body:await res.json(), cookie:res.headers.get('set-cookie')?.split(';')[0] };
  }
  async function account(email) {
    const response=await request('/api/auth/signup',{method:'POST',body:{email,password:'testing-password-2026'}});
    assert.equal(response.status,200,JSON.stringify(response.body)); return response.cookie;
  }
  const a=await account('merchant-a@example.invalid'), b=await account('merchant-b@example.invalid');
  const workspace=await worker.fetch(new Request('https://staging.example/workspace',{headers:{cookie:a}}),env);
  assert.equal(workspace.status,200);
  assert.match(workspace.headers.get('content-security-policy'), /connect-src 'self'/);
  assert.match(await workspace.text(), /إنشاء متجر تجريبي/);
  const noSession=await request('/api/platform/stores'); assert.equal(noSession.status,401);
  const crossOrigin=await request('/api/platform/stores',{method:'POST',cookie:a,origin:'https://untrusted.example',body:{name:'Demo',slug:'demo-store'}}); assert.equal(crossOrigin.status,403);
  const created=await request('/api/platform/stores',{method:'POST',cookie:a,body:{name:'متجر تجريبي',slug:'demo-store'}});
  assert.equal(created.status,201,JSON.stringify(created.body)); const storeId=created.body.store.id;
  assert.equal((await request('/api/platform/stores',{cookie:a})).body.stores[0].id,storeId);
  assert.equal((await request('/api/platform/stores',{cookie:b})).body.stores.length,0);
  assert.equal((await request('/api/platform/stores/'+storeId,{cookie:b})).status,404);
  const product=await request('/api/platform/stores/'+storeId+'/products',{method:'POST',cookie:a,body:{name:'منتج تجريبي',sku:'DEMO-1',price_cents:1200,stock:3}});
  assert.equal(product.status,201,JSON.stringify(product.body));
  const read=await request('/api/platform/stores/'+storeId+'/products',{cookie:a});
  assert.equal(read.status,200); assert.equal(read.body.products[0].id,product.body.product.id);
  assert.equal((await request('/api/platform/stores/'+storeId+'/products',{cookie:b})).status,404);
  assert.equal((await request('/api/platform/stores/'+storeId+'/products',{method:'POST',cookie:b,body:{name:'no',sku:'NO',price_cents:1}})).status,404);
  await db.prepare("UPDATE staging_tenant_members SET role='customer' WHERE user_id=(SELECT id FROM staging_users WHERE email=?1)").bind('merchant-a@example.invalid').run();
  assert.equal((await request('/api/platform/stores',{method:'POST',cookie:a,body:{name:'Denied',slug:'denied-store'}})).status,403);
  assert.equal((await request('/api/platform/stores/'+storeId+'/products',{method:'POST',cookie:a,body:{name:'Denied',sku:'DENIED',price_cents:0}})).status,403);
  const logout=await request('/api/auth/logout',{method:'POST',cookie:a}); assert.equal(logout.status,200);
  assert.equal((await request('/api/platform/stores',{cookie:a})).status,401);
});
