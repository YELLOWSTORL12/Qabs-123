import test from 'node:test';
import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { createInterface } from 'node:readline';
import { AUTH_SCHEMA, sha256 } from '../infrastructure/cloudflare/workers/qabs-isolated-staging-worker-staging/auth.mjs';
import { ensureSchema } from '../infrastructure/cloudflare/workers/qabs-isolated-staging-worker-staging/platform.mjs';
import { nativeStoreCommerceRoute } from '../infrastructure/cloudflare/workers/qabs-isolated-staging-worker-staging/native-store-commerce.mjs';

// Real SQLite-backed D1 test double: keeps this integration test isolated from
// Cloudflare and from any shared/staging database.
const sqliteBridge = String.raw`import json, sqlite3, sys
conn = sqlite3.connect(':memory:', isolation_level=None)
conn.row_factory = sqlite3.Row
conn.execute('PRAGMA foreign_keys=ON')
for line in sys.stdin:
    try:
        cmd = json.loads(line); op = cmd['op']
        if op == 'exec':
            conn.executescript(cmd['sql']); result = None
        elif op in ('run', 'first', 'all'):
            cur = conn.execute(cmd['sql'], cmd.get('args', []))
            if op == 'run': result = {'meta': {'changes': max(cur.rowcount, 0)}}
            elif op == 'first':
                row = cur.fetchone(); result = dict(row) if row is not None else None
            else: result = {'results': [dict(row) for row in cur.fetchall()]}
        elif op == 'batch':
            conn.execute('BEGIN')
            try:
                result = []
                for item in cmd['items']:
                    cur = conn.execute(item['sql'], item.get('args', []))
                    result.append({'meta': {'changes': max(cur.rowcount, 0)}})
                conn.execute('COMMIT')
            except Exception:
                conn.execute('ROLLBACK'); raise
        elif op == 'close':
            conn.close(); result = None
        else: raise ValueError('unknown operation')
        print(json.dumps({'ok': True, 'result': result}), flush=True)
        if op == 'close': break
    except Exception as error:
        print(json.dumps({'ok': False, 'error': str(error)}), flush=True)
`;

class SQLiteD1 {
  constructor() {
    this.proc = spawn('python3', ['-u', '-c', sqliteBridge], { stdio: ['pipe', 'pipe', 'inherit'] });
    this.queue = [];
    createInterface({ input: this.proc.stdout }).on('line', line => {
      const pending = this.queue.shift();
      if (!pending) return;
      const response = JSON.parse(line);
      if (response.ok) pending.resolve(response.result);
      else pending.reject(new Error(response.error));
    });
    this.proc.on('exit', code => {
      if (code !== 0) {
        for (const pending of this.queue.splice(0)) pending.reject(new Error(`SQLite bridge exited: ${code}`));
      }
    });
  }
  request(value) {
    return new Promise((resolve, reject) => {
      this.queue.push({ resolve, reject });
      this.proc.stdin.write(JSON.stringify(value) + '\n');
    });
  }
  exec(sql) { return this.request({ op: 'exec', sql }); }
  prepare(sql) {
    const db = this;
    const make = args => ({
      sql, args,
      bind: (...next) => make(next),
      run: () => db.request({ op: 'run', sql, args }),
      first: () => db.request({ op: 'first', sql, args }),
      all: () => db.request({ op: 'all', sql, args })
    });
    return make([]);
  }
  batch(statements) {
    return this.request({ op: 'batch', items: statements.map(({ sql, args }) => ({ sql, args })) });
  }
  async close() {
    await this.request({ op: 'close' });
    this.proc.stdin.end();
  }
}

async function setupInventory() {
  const db = new SQLiteD1();
  await db.exec(AUTH_SCHEMA);
  await ensureSchema(db);
  await db.exec(`CREATE TABLE staging_stores (
    id TEXT PRIMARY KEY,
    tenant_id TEXT NOT NULL REFERENCES staging_tenants(id),
    name TEXT, slug TEXT, status TEXT, created_at TEXT
  )`);

  for (const suffix of ['a', 'b', 's']) {
    const created = '2026-01-01T00:00:00.000Z';
    await db.prepare('INSERT INTO staging_users (id,email,password_hash,role,created_at) VALUES (?,?,?,?,?)')
      .bind('user-' + suffix, suffix + '@example.invalid', 'not-used', 'customer', created).run();
    await db.prepare('INSERT INTO staging_user_role_grants (grant_id,user_id,role,granted_at,reason) VALUES (?,?,?,?,?)')
      .bind('grant-' + suffix, 'user-' + suffix, 'customer', created, 'test fixture').run();
    await db.prepare('INSERT INTO staging_sessions (token_hash,user_id,expires_at,created_at) VALUES (?,?,?,?)')
      .bind(await sha256('token-' + suffix), 'user-' + suffix, Math.floor(Date.now() / 1000) + 3600, created).run();
    await db.prepare('INSERT INTO staging_tenants (id,name,created_at) VALUES (?,?,?)')
      .bind('tenant-' + suffix, 'Tenant ' + suffix, created).run();
    await db.prepare('INSERT INTO staging_tenant_members (tenant_id,user_id,role,created_at) VALUES (?,?,?,?)')
      .bind('tenant-' + suffix, 'user-' + suffix, suffix === 's' ? 'support' : 'owner', created).run();
    await db.prepare('INSERT INTO staging_stores (id,tenant_id,name,slug,status,created_at) VALUES (?,?,?,?,?,?)')
      .bind('store-' + suffix, 'tenant-' + suffix, 'Store ' + suffix, 'store-' + suffix, 'draft', created).run();
  }

  const call = async (user, store, path, method = 'GET', data) => {
    const url = 'https://test.example.invalid/api/native-commerce/stores/' + store + '/' + path;
    const headers = {
      cookie: 'qabs_staging_session=token-' + user,
      origin: 'https://test.example.invalid',
      'content-type': 'application/json',
      'idempotency-key': crypto.randomUUID()
    };
    const request = new Request(url, {
      method,
      headers,
      ...(data === undefined ? {} : { body: JSON.stringify(data) })
    });
    const response = await nativeStoreCommerceRoute(request, { DB: db }, new URL(url));
    return { status: response.status, body: await response.json() };
  };
  return { db, call };
}

test('native inventory locations and stock adjustments are tenant-isolated and revision-safe', async t => {
  const { db, call } = await setupInventory();
  t.after(async () => db.close());

  const createVariant = async (user, store) => {
    const product = await call(user, store, 'products', 'POST', { title: 'Test product' });
    assert.equal(product.status, 201);
    const variant = await call(user, store, 'variants', 'POST', {
      product_id: product.body.product.id,
      sku: 'SKU-' + user,
      price_cents: 100,
      currency: 'USD'
    });
    assert.equal(variant.status, 201);
    return variant.body.variant.id;
  };

  const variantA = await createVariant('a', 'store-a');
  const variantB = await createVariant('b', 'store-b');

  const createdA = await call('a', 'store-a', 'locations', 'POST', { name: 'Warehouse A' });
  assert.equal(createdA.status, 201);
  const locationA = createdA.body.location.id;
  assert.equal((await call('a', 'store-a', 'locations', 'POST', { name: 'Warehouse A' })).status, 409);

  const createdB = await call('b', 'store-b', 'locations', 'POST', { name: 'Warehouse B' });
  assert.equal(createdB.status, 201);
  const locationB = createdB.body.location.id;

  assert.deepEqual((await call('a', 'store-a', 'locations')).body.locations.map(x => x.id), [locationA]);
  assert.equal((await call('a', 'store-a', 'inventory/initialize', 'POST', { variant_id: variantB, location_id: locationA })).status, 404);
  assert.equal((await call('a', 'store-a', 'inventory/initialize', 'POST', { variant_id: variantA, location_id: locationB })).status, 404);
  assert.equal((await call('b', 'store-a', 'inventory/initialize', 'POST', { variant_id: variantA, location_id: locationA })).status, 404);
  assert.equal((await call('s', 'store-s', 'locations', 'POST', { name: 'Forbidden location' })).status, 403);

  const initialized = await call('a', 'store-a', 'inventory/initialize', 'POST', { variant_id: variantA, location_id: locationA });
  assert.equal(initialized.status, 201);
  assert.equal(initialized.body.level.quantity, 0);
  assert.equal((await call('a', 'store-a', 'inventory/initialize', 'POST', { variant_id: variantA, location_id: locationA })).status, 409);

  assert.equal((await call('a', 'store-a', 'inventory', 'POST', { variant_id: variantA, location_id: locationA, delta: 8, revision: 1 })).status, 200);
  assert.equal((await call('a', 'store-a', 'inventory', 'POST', { variant_id: variantA, location_id: locationA, delta: 5, revision: 1 })).status, 409);
  assert.equal((await call('a', 'store-a', 'inventory', 'POST', { variant_id: variantA, location_id: locationA, delta: -9, revision: 2 })).status, 409);
  assert.equal((await call('a', 'store-a', 'inventory', 'POST', { variant_id: variantA, location_id: locationA, delta: -3, revision: 2 })).status, 200);

  const inventory = await call('a', 'store-a', 'inventory');
  assert.equal(inventory.body.levels.length, 1);
  assert.equal(inventory.body.levels[0].quantity, 5);
  assert.equal(inventory.body.levels[0].revision, 3);
  assert.equal((await call('b', 'store-a', 'inventory')).status, 404);
  assert.equal((await call('b', 'store-b', 'inventory')).body.levels.length, 0);

  const audit = await db.prepare("SELECT action FROM native_store_audit_events WHERE store_id='store-a'").all();
  const actions = audit.results.map(row => row.action);
  assert.equal(actions.filter(action => action === 'inventory.initialized').length, 1);
  assert.equal(actions.filter(action => action === 'inventory.adjusted').length, 2);
});


test('inventory endpoints enforce same-origin and same-store boundaries', async t => {
  const {db,call}=await setupInventory(); t.after(async()=>db.close());
  const url='https://test.example.invalid/api/native-commerce/stores/store-a/locations';
  const unauth=await nativeStoreCommerceRoute(new Request(url),{DB:db},new URL(url));
  assert.equal(unauth.status,401);
  const crossOrigin=await nativeStoreCommerceRoute(new Request(url,{method:'POST',headers:{cookie:'qabs_staging_session=token-a',origin:'https://evil.example.invalid','content-type':'application/json'},body:JSON.stringify({name:'Bad'})}),{DB:db},new URL(url));
  assert.equal(crossOrigin.status,403);
  await db.prepare('INSERT INTO staging_stores (id,tenant_id,name,slug,status,created_at) VALUES (?,?,?,?,?,?)').bind('store-other','tenant-a','Other','other','draft','2026-01-01').run();
  const product=await call('a','store-a','products','POST',{title:'A'});
  const variant=await call('a','store-a','variants','POST',{product_id:product.body.product.id,sku:'a',price_cents:100,currency:'USD'});
  const location=await call('a','store-other','locations','POST',{name:'Other location'});
  assert.equal((await call('a','store-a','inventory/initialize','POST',{variant_id:variant.body.variant.id,location_id:location.body.location.id})).status,404);
  assert.equal((await call('a','store-a','inventory/initialize/extra','POST',{variant_id:variant.body.variant.id,location_id:location.body.location.id})).status,404);
});
