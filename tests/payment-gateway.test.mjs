import test from 'node:test';
import assert from 'node:assert/strict';
import { validatePaymentIntent, verifyWebhookSignature } from '../infrastructure/cloudflare/worker-template/src/paymentGateway.mjs';

test('payment intent requires provider-safe amount and idempotency', () => {
  assert.equal(validatePaymentIntent({ provider: 'stripe', amount_minor: 1200, currency: 'USD' }, { idempotencyKey: 'checkout:123456' }).ok, true);
  assert.equal(validatePaymentIntent({ provider: 'stripe', amount_minor: 0, currency: 'USD' }, { idempotencyKey: 'checkout:123456' }).ok, false);
  assert.equal(validatePaymentIntent({ provider: 'stripe', amount_minor: 1200, currency: 'USD' }, { idempotencyKey: '' }).ok, false);
  assert.equal(validatePaymentIntent({ provider: 'stripe', amount_minor: 1200, currency: 'USD' }, { idempotencyKey: 'checkout:123456' }).values.provider, 'stripe');
});

test('webhook signatures require the exact HMAC', async () => {
  const body = JSON.stringify({ id: 'evt_123456', type: 'payment.succeeded' });
  const key = await crypto.subtle.importKey('raw', new TextEncoder().encode('preview-secret-123456'), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  const bytes = new Uint8Array(await crypto.subtle.sign('HMAC', key, new TextEncoder().encode(body)));
  const signature = Array.from(bytes, byte => byte.toString(16).padStart(2, '0')).join('');
  assert.equal(await verifyWebhookSignature('preview-secret-123456', body, `sha256=${signature}`), true);
  assert.equal(await verifyWebhookSignature('preview-secret-123456', body + 'x', signature), false);
});


test('platform owner/admin role does not bypass store-scoped finance membership', async () => {
  const { createPaymentHandler } = await import('../infrastructure/cloudflare/worker-template/src/paymentGateway.mjs');
  const queries = [];
  const db = {
    prepare(sql) {
      queries.push(sql);
      return { bind() { return this; }, async first() { return null; }, async all() { return { results: [] }; } };
    }
  };
  const handler = createPaymentHandler({
    json: (body, status = 200) => Response.json(body, { status }),
    currentSession: async () => ({ id: 'platform-admin', role: 'admin' }),
    mutationSession: async () => ({ row: { id: 'platform-admin', role: 'admin' } }),
    readJson: async () => ({})
  });
  const response = await handler(new Request('https://example.test/finance', { method: 'GET' }), { DB: db }, 'foreign-store');
  assert.equal(response.status, 404);
  assert.equal(queries.length, 1, 'must not issue an unscoped admin fallback query');
  assert.match(queries[0], /owner_user_id=\?/);
  assert.match(queries[0], /store_member_permissions/);
});

test('invoice ownership uses the user_id column defined by the data-plane migration', async () => {
  const { createPaymentHandler } = await import('../infrastructure/cloudflare/worker-template/src/paymentGateway.mjs');
  const queries = [];
  const bindings = [];
  const db = {
    prepare(sql) {
      queries.push(sql);
      return {
        bind(...values) { bindings.push({ sql, values }); return this; },
        async first() {
          if (sql.includes('FROM stores')) return { id: 'store-12345678', owner_user_id: 'buyer-123' };
          if (sql.includes('FROM invoices')) return { id: 'invoice-12345678' };
          if (sql.includes('FROM payment_transactions')) return null;
          return null;
        },
        async run() { return { success: true }; }
      };
    }
  };
  const handler = createPaymentHandler({
    json: (body, status = 200) => Response.json(body, { status }),
    currentSession: async () => ({ id: 'buyer-123', role: 'customer' }),
    mutationSession: async () => ({ row: { id: 'buyer-123', role: 'customer' } }),
    readJson: async () => ({ provider: 'cod', amount_minor: 1200, currency: 'USD', invoice_id: 'invoice-12345678' })
  });
  const request = new Request('https://example.test/finance', {
    method: 'POST', headers: { 'Idempotency-Key': 'invoice-check:123456' }
  });
  const response = await handler(request, { DB: db }, 'store-12345678');
  assert.equal(response.status, 201);
  const invoiceQuery = queries.find(sql => sql.includes('FROM invoices'));
  assert.match(invoiceQuery, /WHERE id=\? AND user_id=\? AND store_id=\?/);
  assert.doesNotMatch(invoiceQuery, /customer_user_id/);
  assert.deepEqual(bindings.find(item => item.sql === invoiceQuery).values, ['invoice-12345678', 'buyer-123', 'store-12345678']);
});
