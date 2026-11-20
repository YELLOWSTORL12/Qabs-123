// Local-only browser rehearsal: synthetic data, loopback server, SQLite in memory.
// Requires Node >=22 with node:sqlite and externally installed Playwright + Chromium.
const { test } = require('node:test');
const assert = require('node:assert/strict');
const { DatabaseSync } = require('node:sqlite');
const { createServer } = require('node:http');
const { readFileSync } = require('node:fs');
const path = require('node:path');
const { chromium } = require('playwright');
const root = path.resolve(__dirname, '../..');
class Statement {
  constructor(db, sql) { this.db = db; this.sql = sql; this.args = []; }
  bind(...args) { this.args = args; return this; }
  first() { return this.db.prepare(this.sql).get(...this.args) ?? null; }
  all() { return { results: this.db.prepare(this.sql).all(...this.args) }; }
  run() { return this.db.prepare(this.sql).run(...this.args); }
}
class LocalD1 {
  constructor() { this.db = new DatabaseSync(':memory:'); this.db.exec(readFileSync(path.join(root, 'apps/staging-journey/schema.sql'), 'utf8')); }
  prepare(sql) { return new Statement(this.db, sql); }
  batch(statements) { this.db.exec('BEGIN'); try { const values = statements.map(s => s.run()); this.db.exec('COMMIT'); return values; } catch (error) { this.db.exec('ROLLBACK'); throw error; } }
}
const staticFiles = { '/': ['index.html', 'text/html'], '/index.html': ['index.html', 'text/html'], '/app.js': ['app.js', 'text/javascript'], '/styles.css': ['styles.css', 'text/css'] };
test('local synthetic browser journey and selected cross-tenant boundaries', { timeout: 60000 }, async () => {
  const { handleRequest } = await import('../../apps/staging-journey/worker.mjs');
  const db = new LocalD1(); let origin; let browser;
  const server = createServer(async (req, res) => {
    try {
      const url = new URL(req.url, origin);
      const file = staticFiles[url.pathname];
      if (file && req.method === 'GET') { res.writeHead(200, { 'content-type': file[1] }); res.end(readFileSync(path.join(root, 'apps/customer-portal', file[0]))); return; }
      if (!url.pathname.startsWith('/api/')) { res.writeHead(404); res.end(); return; }
      const parts=[]; for await (const chunk of req) parts.push(chunk);
      const options={ method:req.method, headers:req.headers };
      if (!['GET','HEAD'].includes(req.method)) options.body=Buffer.concat(parts);
      const result=await handleRequest(new Request(url,options), {DB:db, APP_ORIGIN:origin});
      res.writeHead(result.status, Object.fromEntries(result.headers)); res.end(Buffer.from(await result.arrayBuffer()));
    } catch (e) { console.error('local harness error:',e.message); res.writeHead(500); res.end(); }
  });
  await new Promise(resolve=>server.listen(0,'127.0.0.1',resolve)); origin=`http://127.0.0.1:${server.address().port}`;
  try {
    browser=await chromium.launch({headless:true, executablePath:process.env.CHROMIUM_PATH || '/usr/local/bin/chromium',args:['--no-sandbox']});
    const ctxA=await browser.newContext(); const a=await ctxA.newPage();
    const setup=async p=>{ await p.route('**/*', route=>route.request().url().startsWith(origin+'/') ? route.continue() : route.abort()); await p.goto(origin); };
    await setup(a);
    assert.equal(await a.locator('#login-form').isVisible(),true);
    assert.equal(await a.locator('#register-form').isVisible(),false);
    assert.equal(await a.locator('#workspace-view').isVisible(),false);
    const register=async (p, email, name)=>{
      await p.locator('[data-tab=register]').click();
      assert.equal(await p.locator('#login-form').isVisible(),false);
      assert.equal(await p.locator('#register-form').isVisible(),true);
      for (const [field,value] of Object.entries({email,password:'Synthetic-Only-12345',tenantName:name,storeName:`${name} Store`})) await p.locator(`#register-form [name=${field}]`).fill(value);
      await p.locator('#register-form button[type=submit]').click();
      await p.locator('#workspace-view').waitFor({state:'visible'});
      assert.equal(await p.locator('#auth-view').isVisible(),false);
      return p.evaluate(async()=>await (await fetch('/api/workspace')).json());
    };
    const aw=await register(a,'alpha@example.test','Synthetic Alpha');
    const cookie=(await ctxA.cookies()).find(c=>c.name==='qabs_session');
    assert.ok(cookie && cookie.httpOnly && cookie.secure && cookie.sameSite==='Strict');
    assert.equal(await a.evaluate(()=>document.cookie.includes('qabs_session=')),false);
    await a.locator('#product-form [name=title]').fill('Synthetic Product');
    await a.locator('#product-form [name=sku]').fill('SYNTH-1');
    await a.locator('#product-form [name=priceCents]').fill('100');
    await a.locator('#product-form [name=stock]').fill('3');
    const [productResponse] = await Promise.all([a.waitForResponse(r=>r.url().endsWith('/api/products') && r.request().method()==='POST'), a.locator('#product-form button[type=submit]').click()]);
    assert.equal(productResponse.status(), 201, `product create status ${productResponse.status()} ${await productResponse.text()}`);
    await a.getByText('Synthetic Product', {exact:true}).first().waitFor();
    const product=await a.evaluate(async id=>(await (await fetch('/api/products?storeId='+encodeURIComponent(id))).json()).products[0],aw.stores[0].id);
    await a.locator('#cart-form button[type=submit]').click();
    await a.locator('#cart-list').getByText('Synthetic Product',{exact:true}).waitFor();
    await a.locator('#order-form [name=productId]').fill(product.id);
    await a.locator('#order-form button[type=submit]').click();
    await a.locator('[data-order-action=pending]').waitFor();
    const aw2=await a.evaluate(async()=>await (await fetch('/api/workspace')).json());
    assert.equal(aw2.orders.length,1); assert.equal(aw2.orders[0].status,'draft');
    await a.locator('#customer-form [name=name]').fill('Synthetic Customer');
    await a.locator('#customer-form [name=email]').fill('customer@example.test');
    await a.locator('#customer-form button[type=submit]').click();
    await a.locator('#customers-list').getByText('Synthetic Customer',{exact:true}).waitFor();
    await a.locator('#banking-form [name=provider]').fill('Synthetic Provider');
    await a.locator('#banking-form [name=label]').fill('Synthetic Method');
    await a.locator('#banking-form button[type=submit]').click();
    await a.locator('#banking-list').getByText('Synthetic Method',{exact:true}).waitFor();
    await a.locator('#store-form [name=name]').fill('Synthetic Second Store');
    await a.locator('#store-form button[type=submit]').click();
    await a.locator('#stores-list').getByText('Synthetic Second Store',{exact:true}).waitFor();
    const otherStore=await a.locator('#cart-store-select option').evaluateAll((options,id)=>options.find(o=>o.value!==id).value,aw.stores[0].id);
    await a.locator('#cart-store-select').selectOption(otherStore);
    await a.locator('#cart-store-select').selectOption(aw.stores[0].id);
    await a.locator('#cart-list').getByText('Synthetic Product',{exact:true}).waitFor();
    const ctxB=await browser.newContext();const b=await ctxB.newPage();await setup(b);await register(b,'beta@example.test','Synthetic Beta');
    const checks=await b.evaluate(async ({tenantId,storeId,orderId})=>{
      const get=async url=>(await fetch(url)).status;
      const post=async (url,body)=>(await fetch(url,{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify(body)})).status;
      return [await get('/api/stores?tenantId='+encodeURIComponent(tenantId)),await get('/api/orders?tenantId='+encodeURIComponent(tenantId)),await get('/api/products?storeId='+encodeURIComponent(storeId)),await post('/api/stores',{tenantId,name:'Synthetic unauthorized'}),(await fetch('/api/orders/'+encodeURIComponent(orderId),{method:'PATCH',headers:{'content-type':'application/json'},body:JSON.stringify({status:'pending'})})).status];
    },{tenantId:aw.tenant.id,storeId:aw.stores[0].id,orderId:aw2.orders[0].id});
    assert.deepEqual(checks,[403,403,404,403,404]);
    await a.locator('#logout-button').click(); await a.locator('#auth-view').waitFor({state:'visible'});
    assert.equal(await a.locator('#workspace-view').isVisible(),false);
    assert.equal(await a.evaluate(async()=>(await fetch('/api/workspace')).status),401);
    await a.locator('[data-tab=login]').click();
    await a.locator('#login-form [name=email]').fill('alpha@example.test');
    await a.locator('#login-form [name=password]').fill('Synthetic-Only-12345');
    await a.locator('#login-form button[type=submit]').click();
    await a.locator('#workspace-view').waitFor({state:'visible'});
    assert.equal(await a.locator('#auth-view').isVisible(),false);
    const csrf=await handleRequest(new Request(origin+'/api/stores',{method:'POST',headers:{origin:'https://foreign.invalid','content-type':'application/json'},body:'{}'}),{DB:db,APP_ORIGIN:origin});
    assert.equal(csrf.status,403);
  } finally { if(browser)await browser.close(); await new Promise(resolve=>server.close(resolve)); db.db.close(); }
});
