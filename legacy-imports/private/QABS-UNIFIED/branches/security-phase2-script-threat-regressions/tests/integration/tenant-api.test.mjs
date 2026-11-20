import { test, before, after } from 'node:test';
import assert from 'node:assert/strict';
import { createExperiment } from '../../experiments/tenant-api/app.mjs';
const app=createExperiment(); let base;
before(async () => {
  app.db.exec("INSERT INTO tenants(id) VALUES ('tenant-a'),('tenant-b'); INSERT INTO memberships VALUES ('alice','tenant-a','owner'),('bob','tenant-b','owner'),('mona','tenant-a','manager'),('vera','tenant-a','viewer'); INSERT INTO products VALUES ('tenant-a','a-item','A'),('tenant-b','b-item','B');");
  for (const [token,user] of [['tokenA','alice'],['tokenB','bob'],['tokenM','mona'],['tokenV','vera']]) app.sessions.set(token,user);
  await new Promise(resolve=>app.server.listen(0,'127.0.0.1',resolve));
  base=`http://127.0.0.1:${app.server.address().port}`;
});
after(async () => { await new Promise(resolve=>app.server.close(resolve)); app.db.close(); });
async function call(token,path,method='GET',body) {
  const res=await fetch(base+path,{method,headers:{...(token?{authorization:`Bearer ${token}`}:{})},...(body===undefined?{}:{body:typeof body === 'string'?body:JSON.stringify(body)})});
  return {status:res.status,body:await res.json()};
}
const a='/v1/tenants/tenant-a/products', b='/v1/tenants/tenant-b/products';
test('unauthenticated request is denied',async()=>assert.equal((await call(null,a)).status,401));
test('forged session is denied',async()=>assert.equal((await call('forged',a)).status,401));
test('owner A reads own catalog only',async()=>assert.deepEqual((await call('tokenA',a)).body.products.map(p=>p.id),['a-item']));
test('owner B reads own item',async()=>assert.equal((await call('tokenB',b+'/b-item')).body.name,'B'));
test('A cannot select B tenant',async()=>assert.equal((await call('tokenA',b)).status,403));
test('A cannot read B product through A tenant',async()=>assert.equal((await call('tokenA',a+'/b-item')).status,404));
test('A cannot update B tenant item',async()=>assert.equal((await call('tokenA',b+'/b-item','PATCH',{name:'stolen'})).status,403));
test('A cannot update B ID through A tenant',async()=>assert.equal((await call('tokenA',a+'/b-item','PATCH',{name:'stolen'})).status,404));
test('A cannot delete B tenant item',async()=>assert.equal((await call('tokenA',b+'/b-item','DELETE')).status,403));
test('A cannot delete B ID through A tenant',async()=>assert.equal((await call('tokenA',a+'/b-item','DELETE')).status,404));
test('B item is unchanged after cross-tenant writes',async()=>assert.equal((await call('tokenB',b+'/b-item')).body.name,'B'));
test('manager creates and updates own product',async()=>{assert.equal((await call('tokenM',a,'POST',{id:'m-item',name:'M'})).status,201);assert.equal((await call('tokenM',a+'/m-item','PATCH',{name:'M2'})).status,200)});
test('viewer can read but cannot create',async()=>{assert.equal((await call('tokenV',a)).status,200);assert.equal((await call('tokenV',a,'POST',{id:'v-item',name:'V'})).status,403)});
test('viewer cannot modify or delete',async()=>{assert.equal((await call('tokenV',a+'/a-item','PATCH',{name:'X'})).status,403);assert.equal((await call('tokenV',a+'/a-item','DELETE')).status,403)});
test('duplicate product conflicts',async()=>assert.equal((await call('tokenA',a,'POST',{id:'a-item',name:'dup'})).status,409));
test('invalid JSON is rejected',async()=>assert.equal((await call('tokenA',a,'POST','{')).status,400));
test('empty product name is rejected',async()=>assert.equal((await call('tokenA',a,'POST',{id:'z',name:' '})).status,400));
test('invalid path injection is rejected',async()=>assert.equal((await call('tokenA','/v1/tenants/tenant-a%27/products')).status,404));
test('B cannot use own membership to read A',async()=>assert.equal((await call('tokenB',a)).status,403));
test('session loses access after membership revocation',async()=>{app.db.prepare('DELETE FROM memberships WHERE user_id=? AND tenant_id=?').run('mona','tenant-a');assert.equal((await call('tokenM',a)).status,403)});
test('session revocation invalidates access',async()=>{app.sessions.delete('tokenV');assert.equal((await call('tokenV',a)).status,401)});
test('body tenant ID cannot override authenticated request scope',async()=>{assert.equal((await call('tokenA',a,'POST',{id:'scope-test',name:'scoped',tenantId:'tenant-b'})).status,201);assert.equal((await call('tokenB',b+'/scope-test')).status,404);assert.equal((await call('tokenA',a+'/scope-test')).status,200)});
test('oversized request is rejected',async()=>assert.equal((await call('tokenA',a,'POST',JSON.stringify({id:'big',name:'x'.repeat(5000)}))).status,413));
