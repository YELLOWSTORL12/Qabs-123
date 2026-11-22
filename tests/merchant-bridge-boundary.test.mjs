import test from 'node:test';
import assert from 'node:assert/strict';
import { integrateMerchant } from '../infrastructure/cloudflare/workers/qabs-digital-portal-staging/merchant-bridge.mjs';

test('customer portal does not expose the legacy second-session merchant app', () => {
  const input = {
    HTML: [
      '<nav>',
      '<a data-ar="لوحة التاجر" href="/studio/merchant#/merchant/home">لوحة التاجر</a>',
      '<a href="/studio/merchant#/merchant/settings/general">إعدادات المتجر</a>',
      '<a href="#/stores">متاجري</a>',
      '</nav>',
      '<div class="card merchant-entry"><h2>إدارة المتاجر</h2><p>حساب منفصل</p><a href="/studio/merchant#/merchant/home">فتح</a></div>',
      '<section id="customer-workspace">customer portal</section>'
    ].join('')
  };

  const result = integrateMerchant(input);
  assert.equal(result.HTML.includes('/studio/merchant#/merchant/home'), false);
  assert.equal(result.HTML.includes('/studio/merchant#/merchant/settings/general'), false);
  assert.equal(result.HTML.includes('merchant-entry'), false);
  assert.ok(result.HTML.includes('href="#/stores"'));
  assert.match(result.HTML, /id="customer-workspace"/);
  assert.equal(result.JS, undefined);
});

test('integration preserves the original UI object and unrelated markup', () => {
  const input = { HTML: '<main>safe</main>', JS: 'customer-session', CSS: 'portal-theme' };
  const result = integrateMerchant(input);
  assert.equal(result.JS, input.JS);
  assert.equal(result.CSS, input.CSS);
  assert.ok(result.HTML.includes('<main>safe</main>'));
});
