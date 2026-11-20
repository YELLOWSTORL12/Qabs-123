import test from 'node:test';
import assert from 'node:assert/strict';
import {
  PaymentProviderRegistry,
  InMemoryPaymentStore,
  acceptPaymentWebhook,
  createFakeSandboxProvider,
  createIdempotentPaymentIntent,
  createPaymentIntent,
  createPaymentSession,
  createRefund,
  verifyPaymentWebhook,
  transitionPaymentIntentStatus,
} from '../../packages/payment-contract/index.mjs';

const baseIntent = {
  intentId: 'pi_synthetic_1', tenantId: 'tenant-synthetic', providerKey: 'fake_sandbox',
  amountMinor: 1250, currency: 'USD', idempotencyKey: 'idem_1',
};

function registry() {
  return new PaymentProviderRegistry().register(createFakeSandboxProvider());
}

test('provider registry is explicit and contains only the synthetic adapter', () => {
  const listed = registry().list();
  assert.deepEqual(listed, [{ key: 'fake_sandbox', displayName: 'Synthetic sandbox provider', capabilities: ['payment_intent', 'webhook', 'refund'] }]);
});

test('payment intent and idempotency are tenant-scoped', async () => {
  const store = new InMemoryPaymentStore();
  const first = await createIdempotentPaymentIntent(store, baseIntent, { now: '2026-11-09T00:00:00.000Z' });
  assert.equal(first.replay, false);
  const replay = await createIdempotentPaymentIntent(store, baseIntent, { now: '2026-11-09T00:01:00.000Z' });
  assert.equal(replay.replay, true);
  assert.deepEqual(replay.intent, first.intent);
  const otherTenant = await createIdempotentPaymentIntent(store, { ...baseIntent, tenantId: 'tenant-other' });
  assert.equal(otherTenant.replay, false);
  await assert.rejects(() => createIdempotentPaymentIntent(store, { ...baseIntent, amountMinor: 1300 }), (error) => error.code === 'IDEMPOTENCY_CONFLICT');
  assert.throws(() => createPaymentIntent({ ...baseIntent, amountMinor: 0 }), (error) => error.code === 'INVALID_AMOUNT');
  assert.throws(() => createPaymentIntent({ ...baseIntent, cardNumber: '4111111111111111' }), (error) => error.code === 'INVALID_PAYMENT_INTENT');
});

test('fake provider creates a provider-neutral session without card data', async () => {
  const intent = createPaymentIntent(baseIntent);
  const session = await createPaymentSession(registry(), intent);
  assert.deepEqual(session, {
    intentId: 'pi_synthetic_1', tenantId: 'tenant-synthetic', providerKey: 'fake_sandbox',
    providerSessionId: 'fake_session_pi_synthetic_1', status: 'pending', createdAt: session.createdAt,
  });
  assert.equal('clientSecret' in session, false);
});

test('webhook verification and durable-key seam reject invalid signatures and replay', async () => {
  const provider = createFakeSandboxProvider();
  const reg = new PaymentProviderRegistry().register(provider);
  const payload = JSON.stringify({ eventId: 'evt_1', intentId: 'pi_synthetic_1', tenantId: 'tenant-synthetic', type: 'payment.succeeded', status: 'succeeded' });
  const event = await verifyPaymentWebhook(reg, { providerKey: provider.key, payload, signature: provider.sign(payload) });
  assert.equal(event.status, 'succeeded');
  assert.equal(event.tenantId, 'tenant-synthetic');
  const store = new InMemoryPaymentStore();
  assert.equal((await acceptPaymentWebhook(store, event)).replay, false);
  assert.equal((await acceptPaymentWebhook(store, event)).replay, true);
  assert.equal((await acceptPaymentWebhook(store, { ...event, tenantId: 'tenant-other' })).replay, false);
  await assert.rejects(() => verifyPaymentWebhook(reg, { providerKey: provider.key, payload, signature: 'sha256=invalid' }), (error) => error.code === 'WEBHOOK_SIGNATURE_INVALID');
});

test('refund contract is bounded and excludes provider credentials', () => {
  const refund = createRefund({ refundId: 're_synthetic_1', tenantId: 'tenant-synthetic', providerKey: 'fake_sandbox', intentId: 'pi_synthetic_1', amountMinor: 500, capturedAmountMinor: 1250, currency: 'USD', reason: 'requested_by_customer', idempotencyKey: 'refund_idem_1' });
  assert.equal(refund.status, 'pending');
  assert.equal('apiKey' in refund, false);
  assert.throws(() => createRefund({ refundId: 're_synthetic_2', tenantId: 'tenant-synthetic', providerKey: 'fake_sandbox', intentId: 'pi_synthetic_1', amountMinor: 1300, capturedAmountMinor: 1250, currency: 'USD', reason: 'other', idempotencyKey: 'refund_idem_2' }), /INVALID_REFUND_AMOUNT/);
});

test('contract fails closed on accessors and unsupported providers', async () => {
  const input = { ...baseIntent };
  Object.defineProperty(input, 'tenantId', { enumerable: true, get() { throw new Error('must not read'); } });
  assert.throws(() => createPaymentIntent(input), (error) => error.code === 'ACCESSOR_INPUT');
  await assert.rejects(() => createPaymentSession(new PaymentProviderRegistry(), createPaymentIntent(baseIntent)), (error) => error.code === 'PROVIDER_NOT_REGISTERED');
  const duplicateRegistry = new PaymentProviderRegistry();
  duplicateRegistry.register(createFakeSandboxProvider());
  assert.throws(() => duplicateRegistry.register(createFakeSandboxProvider()), /DUPLICATE_PROVIDER/);
});


test('status transitions are explicit and terminal states cannot regress', () => {
  const initial = createPaymentIntent(baseIntent, { now: '2026-11-09T00:00:00.000Z' });
  const pending = transitionPaymentIntentStatus(initial, 'pending', { now: '2026-11-09T00:01:00.000Z' });
  const succeeded = transitionPaymentIntentStatus(pending, 'succeeded', { now: '2026-11-09T00:02:00.000Z' });
  assert.equal(succeeded.status, 'succeeded');
  assert.equal(succeeded.updatedAt, '2026-11-09T00:02:00.000Z');
  assert.throws(() => transitionPaymentIntentStatus(succeeded, 'pending'), (error) => error.code === 'INVALID_STATUS_TRANSITION');
  assert.throws(() => transitionPaymentIntentStatus(initial, 'succeeded'), (error) => error.code === 'INVALID_STATUS_TRANSITION');
});
