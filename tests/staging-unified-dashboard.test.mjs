import test from 'node:test';
import assert from 'node:assert/strict';
import { renderWorkspace } from '../infrastructure/cloudflare/workers/qabs-isolated-staging-worker-staging/workspace-ui.mjs';
const escape=s=>String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const render=user=>renderWorkspace(user,(_title,body,script)=>body+script,escape);
test('customer dashboard exposes existing workflows without admin navigation',()=>{
 const html=render({email:'customer@example.invalid',role:'customer',roles:['customer']});
 for(const id of ['dash-home','dash-formation','dash-service','dash-requests','dash-stores','dash-products','dash-orders','dash-documents','dash-billing','dash-ai','dash-digital','dash-support','dash-settings']) {assert.ok(html.includes(`href="#${id}"`),id);assert.ok(html.includes(`id="${id}"`),id)}
 for(const id of ['service-request-form','stores-list','product-form','order-form'])assert.ok(html.includes(`id="${id}"`),id);
 assert.ok(html.includes('/studio/formation'));
 assert.ok(!html.includes('href="#dash-admin-requests"'));
 assert.ok(!html.includes('id="admin-stores"'));
 assert.ok(html.includes('بيئة تجريبية'));
});
test('admin links and controls render only for explicitly granted server roles',()=>{
 for(const role of ['admin','super_admin']){const html=render({email:'admin@example.invalid',role,roles:[role]});for(const id of ['dash-admin-requests','dash-admin-stores']){assert.ok(html.includes(`href="#${id}"`));assert.ok(html.includes(`id="${id}"`))}}
 const ungranted=render({email:'example@example.invalid',role:'super_admin',roles:[]});assert.ok(!ungranted.includes('href="#dash-admin-stores"'));
});
test('account information remains HTML escaped',()=>{assert.ok(render({email:'<script>alert(1)</script>',role:'customer',roles:[]}).includes('&lt;script&gt;alert(1)&lt;/script&gt;'));});
test('demo store sections exist without implying unsupported features are active',()=>{
 const html=render({email:'customer@example.invalid',role:'customer',roles:['customer']});
 for(const id of ['dash-create-store','dash-design','dash-pages','dash-inventory','dash-customers','dash-discounts','dash-payments','dash-shipping','dash-domains','dash-apps','dash-analytics']){
  assert.ok(html.includes(`href="#${id}"`),id);assert.ok(html.includes(`id="${id}"`),id);
 }
 for(const label of ['بوابات الدفع غير مفعّلة','لا يتم شراء نطاق أو تغيير DNS','لا تُعرض أرقام تجريبية'])assert.ok(html.includes(label),label);
 assert.ok(html.includes("base+'/inventory'"));assert.ok(html.includes("+'/customers'"));
 assert.ok(html.includes('(Number(order.total_cents)/100).toFixed(2)'));
});
