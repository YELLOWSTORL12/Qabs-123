// Optional local integration test for an independently supplied Worker source.
// QABS_COMMERCE_WORKER must be a local absolute path to commerce/worker.mjs.
// Entirely synthetic in-memory SQLite, not Cloudflare D1 or hosted evidence.
import assert from 'node:assert/strict';
import test from 'node:test';
import { pathToFileURL } from 'node:url';
import { createHash } from 'node:crypto';
import { routeCommerce } from '../../source/staging/commerce-path-adapter.mjs';

const workerPath = process.env.QABS_COMMERCE_WORKER;
test('Commerce prefix auth, tenant isolation and CSRF against a local Worker', { skip: !workerPath && 'set QABS_COMMERCE_WORKER to a reviewed local worker.mjs' }, async (t) => {
  const { DatabaseSync } = await import('node:sqlite');
  const worker = (await import(pathToFileURL(workerPath).href)).default;
  const db = new DatabaseSync(':memory:');
  db.exec(`
    CREATE TABLE qs_users (id TEXT PRIMARY KEY, email TEXT NOT NULL);
    CREATE TABLE qs_sessions (hash TEXT PRIMARY KEY, user_id TEXT, csrf TEXT, expires_at INTEGER);
    CREATE TABLE qs_session_security (hash TEXT PRIMARY KEY, auth_method TEXT);
    CREATE TABLE qs_plans (id TEXT PRIMARY KEY, product_limit INTEGER);
    CREATE TABLE qs_stores (id TEXT PRIMARY KEY, owner_id TEXT, slug TEXT, name TEXT, description TEXT, template TEXT, color TEXT, plan_id TEXT, status TEXT, subscription_state TEXT, requested_features TEXT, payment_mode TEXT, expires_at INTEGER, created_at TEXT);
  `);
  const tokenA='a'.repeat(64), tokenB='b'.repeat(64);
  const hash = s => createHash('sha256').update(s).digest('hex');
  const expiry = Math.floor(Date.now()/1000)+3600;
  for (const [id,email,token,csrf] of [['user-a','a@example.test',tokenA,'csrf-a'],['user-b','b@example.test',tokenB,'csrf-b']]) {
    db.prepare('INSERT INTO qs_users VALUES(?,?)').run(id,email);
    db.prepare('INSERT INTO qs_sessions VALUES(?,?,?,?)').run(hash(token),id,csrf,expiry);
    db.prepare('INSERT INTO qs_session_security VALUES(?,?)').run(hash(token),'magic_link');
  }
  db.exec("INSERT INTO qs_plans VALUES('basic',25)");
  db.prepare('INSERT INTO qs_stores(id,owner_id,slug,name,plan_id,status,created_at) VALUES(?,?,?,?,?,?,?)').run('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa','user-a','tenant-a','A','basic','active','2026-01-01');
  db.prepare('INSERT INTO qs_stores(id,owner_id,slug,name,plan_id,status,created_at) VALUES(?,?,?,?,?,?,?)').run('bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb','user-b','tenant-b','B','basic','active','2026-01-01');
  class Statement {
    constructor(sql) { this.sql=sql; this.args=[]; }
    bind(...args) { this.args=args; return this; }
    async first() { return db.prepare(this.sql).get(...this.args) ?? null; }
    async all() { return {results:db.prepare(this.sql).all(...this.args)}; }
    async run() { return {success:true,meta:db.prepare(this.sql).run(...this.args)}; }
  }
  const env={DB:{prepare(sql){return new Statement(sql)}},APP_ORIGIN:'https://staging.example.test',APP_BASEPATH:'/recovered-commerce',APP_ENVIRONMENT:'staging',PAYMENTS_ENABLED:'false',SHOPIFY_ENABLED:'false'};
  async function call(path,{token,method='GET',origin,csrf}={}) {
    const headers=new Headers(); if(token)headers.set('cookie',`qs_session=${token}`);if(origin)headers.set('origin',origin);if(csrf)headers.set('x-csrf-token',csrf);
    return routeCommerce(worker,new Request(env.APP_ORIGIN+'/recovered-commerce'+path,{method,headers}),env,{});
  }
  await t.test('JavaScript is patched only for the pinned source and otherwise fails closed', async()=>{
    const raw=await worker.fetch(new Request(env.APP_ORIGIN+'/app.js'),env,{});
    const digest=createHash('sha256').update(Buffer.from(await raw.arrayBuffer())).digest('hex');
    const adapted=await call('/app.js');
    if(digest==='90cabfc36030b8b1187c13f209288bce6ab3cbd9d44a763af3bb98b1cd230df0') {
      assert.equal(adapted.status,200);
      const script=await adapted.text();assert.match(script,/path\.startsWith\('\/api\/'\)/);
    } else {
      assert.equal(adapted.status,503);
    }
  });
  await t.test('unauthenticated store request is rejected', async()=>assert.equal((await call('/api/stores')).status,401));
  await t.test('tenant A sees only A',async()=>{const r=await call('/api/stores',{token:tokenA});assert.equal(r.status,200);assert.deepEqual((await r.json()).stores.map(s=>s.id),['aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa']);});
  await t.test('tenant B sees only B',async()=>{const r=await call('/api/stores',{token:tokenB});assert.equal(r.status,200);assert.deepEqual((await r.json()).stores.map(s=>s.id),['bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb']);});
  await t.test('tenant A cannot access tenant B products',async()=>assert.equal((await call('/api/stores/bbbbbbbb-bbbb-4bbb-8bbb-bbbbbbbbbbbb/products',{token:tokenA})).status,404));
  await t.test('state-changing request with wrong origin is rejected',async()=>assert.equal((await call('/api/stores',{token:tokenA,method:'POST',origin:'https://attacker.example',csrf:'csrf-a'})).status,403));
  await t.test('state-changing request without CSRF is rejected',async()=>assert.equal((await call('/api/stores',{token:tokenA,method:'POST',origin:env.APP_ORIGIN})).status,403));
  db.close();
});
