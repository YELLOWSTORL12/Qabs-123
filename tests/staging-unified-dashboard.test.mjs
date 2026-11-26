import test from 'node:test';
import assert from 'node:assert/strict';
import { renderWorkspace } from '../infrastructure/cloudflare/workers/qabs-isolated-staging-worker-staging/workspace-ui.mjs';
const escape=s=>String(s).replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const render=(user,storePage=false)=>renderWorkspace(user,(_title,body,script)=>body+script,escape,{storePage});
const user={email:'customer@example.invalid',role:'customer',roles:['customer']};
const nav=html=>html.match(/<nav class="dashboard-nav"[\s\S]*?<\/nav>/)[0];
test('main dashboard links to independent stores page and retains service workflows',()=>{
 const html=render(user),n=nav(html);
 for(const id of ['dash-home','dash-formation','dash-service','dash-requests','dash-documents','dash-billing','dash-ai','dash-digital','dash-support','dash-settings'])assert.ok(n.includes(`data-dashboard-link="${id}"`),id);
 assert.ok(n.includes('href="/workspace/stores">متاجري</a>'));assert.ok(!n.includes('data-dashboard-link="dash-products"'));
 for(const id of ['service-request-form','stores-list','product-form','order-form'])assert.ok(html.includes(`id="${id}"`),id);
 assert.ok(html.includes('/studio/formation'));assert.ok(!n.includes('dash-admin-requests'));assert.ok(!html.includes('id="admin-stores"'));
});
test('independent store dashboard has distinct navigation and an exit to main workspace',()=>{
 const html=render(user,true),n=nav(html);
 for(const id of ['dash-stores','dash-create-store','dash-design','dash-pages','dash-products','dash-inventory','dash-orders','dash-customers','dash-discounts','dash-payments','dash-shipping','dash-domains','dash-apps','dash-analytics','dash-store-settings']){
  assert.ok(n.includes(`data-dashboard-link="${id}"`),id);assert.ok(html.includes(`id="${id}"`),id);
 }
 assert.ok(n.includes('href="/workspace"'));assert.ok(!n.includes('data-dashboard-link="dash-service"'));assert.ok(!n.includes('dash-admin-stores'));
 for(const label of ['بوابات الدفع غير مفعّلة','لا يتم شراء نطاق أو تغيير DNS','لا تُعرض أرقام تجريبية'])assert.ok(html.includes(label),label);
 assert.ok(html.includes("base+'/inventory'"));assert.ok(html.includes("+'/customers'"));assert.ok(html.includes('(Number(order.total_cents)/100).toFixed(2)'));
});
test('admin links render in the matching page only for server grants',()=>{
 for(const role of ['admin','super_admin']){const u={email:'admin@example.invalid',role,roles:[role]};assert.ok(nav(render(u)).includes('data-dashboard-link="dash-admin-requests"'));assert.ok(nav(render(u,true)).includes('data-dashboard-link="dash-admin-stores"'));assert.ok(!nav(render(u,true)).includes('data-dashboard-link="dash-admin-requests"'));}
 assert.ok(!nav(render({email:'example@example.invalid',role:'super_admin',roles:[]},true)).includes('data-dashboard-link="dash-admin-stores"'));
});
test('account information remains escaped',()=>{assert.ok(render({email:'<script>alert(1)</script>',role:'customer',roles:[]}).includes('&lt;script&gt;alert(1)&lt;/script&gt;'));});

import worker from '../infrastructure/cloudflare/workers/qabs-isolated-staging-worker-staging/entrypoint.mjs';
import { EXPECTED_D1_NAME, EXPECTED_D1_UUID, EXPECTED_R2_BUCKET } from '../infrastructure/cloudflare/workers/qabs-isolated-staging-worker-staging/manifest-guard.mjs';
test('store workspace route requires an authenticated staging session',async()=>{
 const env={DB:{},DOCUMENTS_R2:{},QABS_STAGING_ENV:'staging',QABS_STAGING_D1_UUID:EXPECTED_D1_UUID,QABS_STAGING_D1_NAME:EXPECTED_D1_NAME,QABS_STAGING_DOCUMENTS_R2_BUCKET:EXPECTED_R2_BUCKET,RECOVERED_FORMATION:{fetch:async()=>new Response('synthetic')},RECOVERED_DASHBOARD:{fetch:async()=>new Response('synthetic')},RECOVERED_COMMERCE:{fetch:async()=>new Response('synthetic')}};
 const response=await worker.fetch(new Request('https://staging.example.invalid/workspace/stores'),env);
 assert.equal(response.status,302);assert.equal(response.headers.get('location'),'/login?portal=workspace');
});

test('store customer and product workflows use scoped server APIs',()=>{const html=render(user,true);for(const id of ['customer-form','customer-email','customer-submit','variant-form','variant-product','variant-sku','variant-price','variant-currency','product-submit'])assert.ok(html.includes(`id="${id}"`),id);assert.ok(html.includes("+'/variants'"));assert.ok(html.includes("error.status===409"));assert.ok(html.includes('تعديل العملاء وحذفهم غير متاحين بعد'));});

test('order management stays store scoped and distinguishes test status from payment or shipping',()=>{const html=render(user,true);assert.ok(html.includes('تغيير الحالة لا يعني الدفع أو الشحن الفعلي'));assert.ok(html.includes("status:select.value,revision:order.revision"));assert.ok(html.includes("encodeURIComponent(storeId)+'/orders/'"));assert.ok(html.includes("if(storeId!==activeStoreId)"));for(const status of ['pending','processing','fulfilled','cancelled'])assert.ok(html.includes(status));});
test('inventory interface sends scoped updates with revisions and protects against negative stock conflicts',()=>{const html=render(user,true);for(const id of ['location-form','location-submit','inventory-init-form','inventory-variant','inventory-location','inventory-list'])assert.ok(html.includes(`id="${id}"`),id);assert.ok(html.includes("+'/inventory/initialize'"));assert.ok(html.includes('revision:item.revision'));assert.ok(html.includes('اختيار المتجر تغيّر'));assert.ok(html.includes('لا يتوفر مخزون كافٍ'));});

test('legacy React workspace uses clean paths and does not add hash routes', async () => {
 const { readFile } = await import('node:fs/promises');
 const source = await readFile(new URL('../src/components/PortalView.tsx', import.meta.url), 'utf8');
 assert.match(source, /window\.location\.pathname/);
 assert.match(source, /window\.history\.pushState\(\{ qabsWorkspace: tab \}, '', nextPath\)/);
 assert.doesNotMatch(source, /pushState\([^\n]*#\\\/workspace/);
 assert.doesNotMatch(source, /replaceState\([^\n]*'#\/workspace\/overview'/);
});
