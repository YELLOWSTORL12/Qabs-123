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
