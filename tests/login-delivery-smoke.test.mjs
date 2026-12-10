import test from 'node:test';
import assert from 'node:assert/strict';
import { checkLoginDelivery } from '../scripts/check-login-delivery.mjs';
const origin='https://portal.example.test';
function fake(overrides={}) {
  return async url => {
    const path=new URL(url).pathname;
    const data=overrides[path] || ({
      '/login':[200,'text/html','<link href="/assets/app.css" rel="stylesheet"><script src="/assets/app.js"></script>'],
      '/assets/app.js':[200,'application/javascript','console.log(1)'],
      '/assets/app.css':[200,'text/css','body{}'],
      '/workspace/api/health':[200,'application/json','{}'],
      '/api/auth/session':[401,'application/json','{}']
    }[path]);
    if (!data) throw Error('unexpected request: '+path);
    return new Response(data[2],{status:data[0],headers:{'Content-Type':data[1]}});
  };
}
test('valid asset and anonymous API responses pass',async()=>{assert.deepEqual((await checkLoginDelivery(origin,fake())).problems,[])});
test('HTML fallback for JS and API is detected even with status 200',async()=>{
  const result=await checkLoginDelivery(origin,fake({'/assets/app.js':[200,'text/html','<html>fallback</html>'],'/workspace/api/health':[200,'text/html','fallback']}));
  assert.ok(result.problems.includes('asset_invalid:/assets/app.js'));
  assert.ok(result.problems.includes('api_invalid:/workspace/api/health'));
});
test('missing login script and broken session API fail',async()=>{
  const result=await checkLoginDelivery(origin,fake({'/login':[200,'text/html','<html></html>'],'/api/auth/session':[500,'text/html','error']}));
  assert.ok(result.problems.includes('login_script_missing'));
  assert.ok(result.problems.includes('api_invalid:/api/auth/session'));
});
test('rejects external scripts without requesting them and rejects credentialed origin',async()=>{
  const result=await checkLoginDelivery(origin,fake({'/login':[200,'text/html','<script src="https://external.example.test/app.js"></script>']}));
  assert.ok(result.problems.includes('external_asset_not_checked'));
  await assert.rejects(checkLoginDelivery('https://user:password@portal.example.test',fake()));
});
