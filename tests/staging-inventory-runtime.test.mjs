import test from 'node:test';
import assert from 'node:assert/strict';
import { sha256 } from '../infrastructure/cloudflare/workers/qabs-isolated-staging-worker-staging/auth.mjs';
const inventoryBridge=String.raw`import json, sqlite3, sys
conn = sqlite3.connect(':memory:', isolation_level=None)
conn.row_factory = sqlite3.Row
conn.execute('PRAGMA foreign_keys=ON')
for line in sys.stdin:
    try:
        cmd = json.loads(line); op = cmd['op']
        if op == 'exec': conn.executescript(cmd['sql']); result = None
        elif op in ('run','first','all'):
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
                    cur = conn.execute(item['sql'], item['args'])
                    result.append({'meta': {'changes': max(cur.rowcount, 0)}})
                conn.execute('COMMIT')
            except Exception:
                conn.execute('ROLLBACK'); raise
        elif op == 'close': conn.close(); result = None
        else: raise ValueError('unknown operation')
        print(json.dumps({'ok':True,'result':result}),flush=True)
        if op == 'close': break
    except Exception as error: print(json.dumps({'ok':False,'error':str(error)}),flush=True)
`;
import { spawn } from 'node:child_process';
import { createInterface } from 'node:readline';
import { AUTH_SCHEMA } from '../infrastructure/cloudflare/workers/qabs-isolated-staging-worker-staging/auth.mjs';
import { ensureSchema } from '../infrastructure/cloudflare/workers/qabs-isolated-staging-worker-staging/platform.mjs';
import { nativeStoreCommerceRoute } from '../infrastructure/cloudflare/workers/qabs-isolated-staging-worker-staging/native-store-commerce.mjs';
class InventoryD1 {
 constructor(){this.proc=spawn('python3',['-u','-c',inventoryBridge],{stdio:['pipe','pipe','inherit']});this.queue=[];createInterface({input:this.proc.stdout}).on('line',line=>{const {resolve,reject}=this.queue.shift();const response=JSON.parse(line);if(response.ok)resolve(response.result);else reject(new Error(response.error));});}
 request(value){return new Promise((resolve,reject)=>{this.queue.push({resolve,reject});this.proc.stdin.write(JSON.stringify(value)+'\n');});}
 exec(sql){return this.request({op:'exec',sql});}
 prepare(sql){const db=this;const wrap=(args=[])=>({sql,args,bind:(...a)=>wrap(a),run:()=>db.request({op:'run',sql,args}),first:()=>db.request({op:'first',sql,args}),all:()=>db.request({op:'all',sql,args})});return wrap();}
 batch(stmts){return this.request({op:'batch',items:stmts.map(({sql,args})=>({sql,args}))});}
 async close(){await this.request({op:'close'});this.proc.stdin.end();}
}
async function setupInventory(){
 const db=new InventoryD1();await db.exec(AUTH_SCHEMA);await ensureSchema(db);await db.exec("CREATE TABLE staging_stores(id TEXT PRIMARY KEY,tenant_id TEXT NOT NULL REFERENCES staging_tenants(id),name TEXT,slug TEXT,status TEXT,created_at TEXT)");await db.exec("CREATE TABLE staging_store_access(store_id TEXT NOT NULL,tenant_id TEXT NOT NULL,user_id TEXT NOT NULL,role TEXT NOT NULL,created_at TEXT NOT NULL,PRIMARY KEY(store_id,user_id))");
 for(const [suffix,role] of [['a','owner'],['b','owner'],['s','support']]){
  const created='2026-01-01T00:00:00Z';await db.prepare('INSERT INTO staging_users VALUES (?,?,?,?,?)').bind('user-'+suffix,suffix+'@example.invalid','not-used','customer',created).run();
  await db.prepare('INSERT INTO staging_sessions VALUES (?,?,?,?)').bind(await sha256('token-'+suffix),'user-'+suffix,Math.floor(Date.now()/1000)+3600,created).run();
  await db.prepare('INSERT INTO staging_tenants VALUES (?,?,?)').bind('tenant-'+suffix,'Tenant '+suffix,created).run();
  await db.prepare('INSERT INTO staging_tenant_members VALUES (?,?,?,?)').bind('tenant-'+suffix,'user-'+suffix,role,created).run();
  await db.prepare('INSERT INTO staging_stores VALUES (?,?,?,?,?,?)').bind('store-'+suffix,'tenant-'+suffix,'store','store-'+suffix,'draft',created).run();
  await db.prepare('INSERT INTO staging_store_access VALUES (?,?,?,?,?)').bind('store-'+suffix,'tenant-'+suffix,'user-'+suffix,'owner',created).run();
 }
 const call=async(user,store,path,method='GET',data)=>{const url='https://test.example.invalid/api/native-commerce/stores/'+store+'/'+path;let h={cookie:'qabs_staging_session=token-'+user,origin:'https://test.example.invalid','content-type':'application/json','idempotency-key':crypto.randomUUID()};let req=new Request(url,{method,headers:h,...(data?{body:JSON.stringify(data)}:{})});const r=await nativeStoreCommerceRoute(req,{DB:db},new URL(url));return {status:r.status,body:await r.json()};};
 return {db,call};
}
test('inventory locations, initialization and revisioned adjustments are isolated and persisted',async t=>{
 const {db,call}=await setupInventory();t.after(async()=>db.close());
 const createProduct=async(u,s)=>{const p=await call(u,s,'products','POST',{title:'Test product'});assert.equal(p.status,201);const v=await call(u,s,'variants','POST',{product_id:p.body.product.id,sku:'TEST-'+u,price_cents:100,currency:'USD'});assert.equal(v.status,201);return v.body.variant.id;};
 const va=await createProduct('a','store-a'),vb=await createProduct('b','store-b');
 const locA=await call('a','store-a','locations','POST',{name:'Warehouse'});assert.equal(locA.status,201);const la=locA.body.location.id;
 assert.equal((await call('a','store-a','locations','POST',{name:'Warehouse'})).status,409);
 const locB=await call('b','store-b','locations','POST',{name:'Warehouse B'});const lb=locB.body.location.id;
 const list=await call('a','store-a','locations');assert.deepEqual(list.body.locations.map(x=>x.id),[la]);
 assert.equal((await call('a','store-a','inventory/initialize','POST',{variant_id:vb,location_id:la})).status,404);
 assert.equal((await call('a','store-a','inventory/initialize','POST',{variant_id:va,location_id:lb})).status,404);
 assert.equal((await call('b','store-a','inventory/initialize','POST',{variant_id:va,location_id:la})).status,404);
 assert.equal((await call('s','store-s','locations','POST',{name:'not allowed'})).status,403);
 const initial=await call('a','store-a','inventory/initialize','POST',{variant_id:va,location_id:la});assert.equal(initial.status,201);assert.equal(initial.body.level.quantity,0);
 assert.equal((await call('a','store-a','inventory/initialize','POST',{variant_id:va,location_id:la})).status,409);
 assert.equal((await call('a','store-a','inventory','POST',{variant_id:va,location_id:la,delta:8,revision:1})).status,200);
 assert.equal((await call('a','store-a','inventory','POST',{variant_id:va,location_id:la,delta:5,revision:1})).status,409);
 assert.equal((await call('a','store-a','inventory','POST',{variant_id:va,location_id:la,delta:-9,revision:2})).status,409);
 assert.equal((await call('a','store-a','inventory','POST',{variant_id:va,location_id:la,delta:-3,revision:2})).status,200);
 const levels=await call('a','store-a','inventory');assert.equal(levels.body.levels.length,1);assert.equal(levels.body.levels[0].quantity,5);assert.equal(levels.body.levels[0].revision,3);
 assert.equal((await call('b','store-a','inventory')).status,404);assert.equal((await call('b','store-b','inventory')).body.levels.length,0);
 const actions=(await db.prepare("SELECT action FROM native_store_audit_events WHERE store_id='store-a'").all()).results.map(x=>x.action);assert.equal(actions.filter(x=>x==='inventory.initialized').length,1);assert.equal(actions.filter(x=>x==='inventory.adjusted').length,2);
});
