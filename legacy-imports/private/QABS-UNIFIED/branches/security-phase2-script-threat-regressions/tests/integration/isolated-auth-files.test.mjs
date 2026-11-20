import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { createIsolatedAuthExperiment } from '../../experiments/isolated-auth-files/app.mjs';
import { createHash } from 'node:crypto';
let now=1_800_000_000_000, base;
const app=createIsolatedAuthExperiment({clock:()=>now});
const credentials=[['alice','synthetic-alice-pass'],['bob','synthetic-bob-password'],['mona','synthetic-mona-pass'],['vera','synthetic-vera-pass']];
const tokens={};
async function call(path,{method='GET',token,body}={}) {
  const res=await fetch(base+path,{method,headers:{...(token?{authorization:`Bearer ${token}`}:{})},...(body===undefined?{}:{body:JSON.stringify(body)})});
  return {status:res.status,body:await res.json(),headers:res.headers};
}
async function login(user,password) { return call('/v1/login',{method:'POST',body:{user,password}}); }
const a='/v1/tenants/tenant-a', b='/v1/tenants/tenant-b';
before(async()=>{
  for (const [id,pwd] of credentials) app.addUser(id,pwd);
  app.db.exec("INSERT INTO tenants VALUES ('tenant-a'),('tenant-b'); INSERT INTO memberships VALUES ('alice','tenant-a','owner'),('bob','tenant-b','owner'),('mona','tenant-a','manager'),('vera','tenant-a','viewer'); INSERT INTO products VALUES ('tenant-a','a-product','A'),('tenant-b','b-product','B');");
  await new Promise(resolve=>app.server.listen(0,'127.0.0.1',resolve)); base=`http://127.0.0.1:${app.server.address().port}`;
  for (const [id,pwd] of credentials) { const result=await login(id,pwd); assert.equal(result.status,200); tokens[id]=result.body.token; }
});
after(async()=>{await new Promise(resolve=>app.server.close(resolve));app.close()});
test('login verifies password and returns noncached bearer session',async()=>{const r=await login('alice','synthetic-alice-pass');assert.equal(r.status,200);assert.equal(r.body.token.length,43);assert.equal(r.headers.get('cache-control'),'no-store')});
test('incorrect password and unknown user get same generic denial',async()=>{const x=await login('alice','incorrect-password'),y=await login('nobody','incorrect-password');assert.equal(x.status,401);assert.deepEqual(x.body,y.body)});
test('session tokens are random and stored as hashes',async()=>{const x=await login('alice','synthetic-alice-pass'),y=await login('alice','synthetic-alice-pass');assert.notEqual(x.body.token,y.body.token);const hash=createHash('sha256').update(x.body.token).digest('hex');assert.ok(app.db.prepare('SELECT 1 FROM sessions WHERE token_hash=?').get(hash));assert.equal(app.db.prepare('SELECT 1 FROM sessions WHERE token_hash=?').get(x.body.token),undefined)});
test('forged and missing bearer tokens denied',async()=>{assert.equal((await call(a+'/products')).status,401);assert.equal((await call(a+'/products',{token:'A'.repeat(43)})).status,401)});
test('owner A reads own but cannot select tenant B',async()=>{assert.equal((await call(a+'/products/a-product',{token:tokens.alice})).body.name,'A');assert.equal((await call(b+'/products/b-product',{token:tokens.alice})).status,403)});
test('owner B sees B and cannot select A',async()=>{assert.equal((await call(b+'/products/b-product',{token:tokens.bob})).body.name,'B');assert.equal((await call(a+'/products',{token:tokens.bob})).status,403)});
test('foreign product id under own tenant is not found',async()=>assert.equal((await call(a+'/products/b-product',{token:tokens.alice})).status,404));
test('manager creates scoped product despite forged tenant in body',async()=>{assert.equal((await call(a+'/products',{method:'POST',token:tokens.mona,body:{id:'m-product',name:'Manager',tenantId:'tenant-b'}})).status,201);assert.equal((await call(b+'/products/m-product',{token:tokens.bob})).status,404);assert.equal((await call(a+'/products/m-product',{token:tokens.mona})).status,200)});
test('viewer reads but cannot create product',async()=>{assert.equal((await call(a+'/products',{token:tokens.vera})).status,200);assert.equal((await call(a+'/products',{method:'POST',token:tokens.vera,body:{id:'v-product',name:'V'}})).status,403)});
test('A and B create separate private files',async()=>{for(const [tenant,user,id,data] of [[a,'alice','file-a','A secret'],[b,'bob','file-b','B secret']]) assert.equal((await call(tenant+'/files',{method:'POST',token:tokens[user],body:{id,contentBase64:Buffer.from(data).toString('base64')}})).status,201)});
test('owners read own files',async()=>{for(const [tenant,user,id,data] of [[a,'alice','file-a','A secret'],[b,'bob','file-b','B secret']]) {const r=await call(tenant+'/files/'+id,{token:tokens[user]});assert.equal(Buffer.from(r.body.contentBase64,'base64').toString(),data)}});
test('cross-tenant file URL and foreign file ID are blocked',async()=>{assert.equal((await call(b+'/files/file-b',{token:tokens.alice})).status,403);assert.equal((await call(a+'/files/file-b',{token:tokens.alice})).status,404);assert.equal((await call(a+'/files/file-a',{token:tokens.bob})).status,403)});
test('viewer cannot upload but can read allowed file',async()=>{assert.equal((await call(a+'/files/file-a',{token:tokens.vera})).status,200);assert.equal((await call(a+'/files',{method:'POST',token:tokens.vera,body:{id:'no',contentBase64:'QQ=='}})).status,403)});
test('traversal file ID rejected and body tenant field cannot change scope',async()=>{assert.equal((await call(a+'/files',{method:'POST',token:tokens.alice,body:{id:'../file-b',contentBase64:'QQ=='}})).status,400);assert.equal((await call(a+'/files',{method:'POST',token:tokens.alice,body:{id:'scope',contentBase64:'QQ==',tenantId:'tenant-b'}})).status,201);assert.equal((await call(b+'/files/scope',{token:tokens.bob})).status,404)});
test('expired sessions are rejected',async()=>{const r=await login('alice','synthetic-alice-pass');now+=16*60*1000;assert.equal((await call(a+'/products',{token:r.body.token})).status,401);now-=16*60*1000});
test('logout revokes session',async()=>{const r=await login('alice','synthetic-alice-pass');assert.equal((await call('/v1/logout',{method:'POST',token:r.body.token})).status,200);assert.equal((await call(a+'/products',{token:r.body.token})).status,401)});
test('membership removal blocks an existing session immediately',async()=>{app.db.prepare('DELETE FROM memberships WHERE user_id=? AND tenant_id=?').run('mona','tenant-a');assert.equal((await call(a+'/products',{token:tokens.mona})).status,403);assert.equal((await call(a+'/files/file-a',{token:tokens.mona})).status,403)});
test('SQL-shaped tenant path is denied',async()=>assert.equal((await call('/v1/tenants/tenant-a%27/products',{token:tokens.alice})).status,404));
test('invalid base64 and oversized request rejected',async()=>{assert.equal((await call(a+'/files',{method:'POST',token:tokens.alice,body:{id:'invalid',contentBase64:'not!'}})).status,400);assert.equal((await call(a+'/files',{method:'POST',token:tokens.alice,body:{id:'huge',contentBase64:'A'.repeat(9000)}})).status,413)});
test('tenant-scoped SQL returns only the requested tenant rows',()=>{const scoped=app.db.prepare('SELECT tenant_id,id FROM products WHERE tenant_id=?').all('tenant-a');assert.ok(scoped.length>0);assert.ok(scoped.every(row=>row.tenant_id==='tenant-a'));assert.equal(scoped.some(row=>row.id==='b-product'),false)});
test('unscoped direct database access is not a row-security boundary',()=>{const rows=app.db.prepare('SELECT DISTINCT tenant_id FROM products ORDER BY tenant_id').all();assert.deepEqual(rows.map(r=>r.tenant_id),['tenant-a','tenant-b'])});
test('owner A cannot write product or file directly to B tenant',async()=>{const loginResult=await login('alice','synthetic-alice-pass');const token=loginResult.body.token;assert.equal((await call(b+'/products',{method:'POST',token,body:{id:'evil',name:'E'}})).status,403);assert.equal((await call(b+'/files',{method:'POST',token,body:{id:'evil',contentBase64:'QQ=='}})).status,403)});
