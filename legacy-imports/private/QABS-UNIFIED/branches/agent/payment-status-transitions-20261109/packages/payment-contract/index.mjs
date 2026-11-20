import { createHmac, timingSafeEqual } from 'node:crypto';

const IDENTIFIER = /^[A-Za-z0-9._:-]{1,128}$/;
const CURRENCY = /^[A-Z]{3}$/;
const PROVIDER_KEY = /^[a-z0-9][a-z0-9._-]{1,63}$/;
const INTENT_STATUSES = new Set(['requires_provider_session', 'pending', 'requires_action', 'succeeded', 'failed', 'canceled']);
const REFUND_REASONS = new Set(['requested_by_customer', 'duplicate', 'fraudulent', 'other']);
const WEBHOOK_STATUSES = new Set(['pending', 'requires_action', 'succeeded', 'failed', 'canceled', 'refunded']);
const STATUS_TRANSITIONS = new Map([
  ['requires_provider_session', new Set(['pending', 'canceled'])],
  ['pending', new Set(['requires_action', 'succeeded', 'failed', 'canceled'])],
  ['requires_action', new Set(['pending', 'succeeded', 'failed', 'canceled'])],
  ['succeeded', new Set()],
  ['failed', new Set()],
  ['canceled', new Set()],
]);

function ownPlainObject(value, allowed, code) {
  if (!value || typeof value !== 'object' || Array.isArray(value)) throw new PaymentContractError(code, 400);
  const keys = Reflect.ownKeys(value);
  if (keys.some((key) => typeof key !== 'string' || !allowed.has(key))) throw new PaymentContractError(code, 400);
  for (const key of keys) {
    const descriptor = Object.getOwnPropertyDescriptor(value, key);
    if (!descriptor || !Object.prototype.hasOwnProperty.call(descriptor, 'value')) throw new PaymentContractError('ACCESSOR_INPUT', 400);
  }
  return value;
}

function identifier(value, code) {
  if (typeof value !== 'string' || !IDENTIFIER.test(value)) throw new PaymentContractError(code, 400);
  return value;
}

function freeze(value) {
  return Object.freeze(value);
}

export class PaymentContractError extends Error {
  constructor(code, status = 400) {
    super(code);
    this.name = 'PaymentContractError';
    this.code = code;
    this.status = status;
  }
}

export class PaymentProviderRegistry {
  #providers = new Map();

  register(adapter) {
    ownPlainObject(adapter, new Set(['key', 'displayName', 'capabilities', 'createSession', 'verifyWebhook', 'createRefund', 'sign']), 'INVALID_PROVIDER');
    if (typeof adapter.key !== 'string' || !PROVIDER_KEY.test(adapter.key)) throw new PaymentContractError('INVALID_PROVIDER_KEY');
    if (typeof adapter.displayName !== 'string' || adapter.displayName.length < 1 || adapter.displayName.length > 100) throw new PaymentContractError('INVALID_PROVIDER');
    if (!Array.isArray(adapter.capabilities) || adapter.capabilities.some((item) => typeof item !== 'string' || !IDENTIFIER.test(item))) throw new PaymentContractError('INVALID_PROVIDER');
    for (const method of ['createSession', 'verifyWebhook', 'createRefund']) {
      if (typeof adapter[method] !== 'function') throw new PaymentContractError('INVALID_PROVIDER');
    }
    if (this.#providers.has(adapter.key)) throw new PaymentContractError('DUPLICATE_PROVIDER', 409);
    this.#providers.set(adapter.key, freeze({ ...adapter, capabilities: freeze([...adapter.capabilities]) }));
    return this;
  }

  get(key) {
    return this.#providers.get(key) ?? null;
  }

  list() {
    return freeze([...this.#providers.values()].map((provider) => freeze({ key: provider.key, displayName: provider.displayName, capabilities: provider.capabilities })));
  }
}

export function createPaymentIntent(input, { now = new Date().toISOString() } = {}) {
  ownPlainObject(input, new Set(['intentId', 'tenantId', 'providerKey', 'amountMinor', 'currency', 'idempotencyKey']), 'INVALID_PAYMENT_INTENT');
  identifier(input.intentId, 'INVALID_INTENT_ID');
  identifier(input.tenantId, 'INVALID_TENANT_ID');
  if (typeof input.providerKey !== 'string' || !PROVIDER_KEY.test(input.providerKey)) throw new PaymentContractError('INVALID_PROVIDER_KEY');
  identifier(input.idempotencyKey, 'INVALID_IDEMPOTENCY_KEY');
  if (!Number.isSafeInteger(input.amountMinor) || input.amountMinor <= 0) throw new PaymentContractError('INVALID_AMOUNT');
  if (typeof input.currency !== 'string' || !CURRENCY.test(input.currency)) throw new PaymentContractError('INVALID_CURRENCY');
  if (typeof now !== 'string' || !now) throw new PaymentContractError('INVALID_TIME');
  return freeze({
    intentId: input.intentId,
    tenantId: input.tenantId,
    providerKey: input.providerKey,
    amountMinor: input.amountMinor,
    currency: input.currency,
    idempotencyKey: input.idempotencyKey,
    status: 'requires_provider_session',
    createdAt: now,
  });
}

export function transitionPaymentIntentStatus(intent, nextStatus, { now = new Date().toISOString() } = {}) {
  ownPlainObject(intent, new Set(['intentId', 'tenantId', 'providerKey', 'amountMinor', 'currency', 'idempotencyKey', 'status', 'createdAt', 'updatedAt']), 'INVALID_PAYMENT_INTENT');
  if (!INTENT_STATUSES.has(intent.status) || !INTENT_STATUSES.has(nextStatus)) throw new PaymentContractError('INVALID_INTENT_STATUS');
  if (!STATUS_TRANSITIONS.get(intent.status).has(nextStatus)) throw new PaymentContractError('INVALID_STATUS_TRANSITION', 409);
  if (typeof now !== 'string' || !now) throw new PaymentContractError('INVALID_TIME');
  return freeze({ ...intent, status: nextStatus, updatedAt: now });
}

export async function createIdempotentPaymentIntent(store, input, options = {}) {
  if (!store || typeof store.get !== 'function' || typeof store.put !== 'function') throw new PaymentContractError('IDEMPOTENCY_STORE_REQUIRED', 503);
  const intent = createPaymentIntent(input, options);
  const scope = `${intent.tenantId}:${intent.providerKey}:${intent.idempotencyKey}`;
  const fingerprint = JSON.stringify([intent.intentId, intent.amountMinor, intent.currency]);
  const previous = await store.get(scope);
  if (previous) {
    if (previous.fingerprint !== fingerprint) throw new PaymentContractError('IDEMPOTENCY_CONFLICT', 409);
    return freeze({ replay: true, intent: previous.intent });
  }
  await store.put(scope, freeze({ fingerprint, intent }));
  return freeze({ replay: false, intent });
}

export async function createPaymentSession(registry, intent, { now = new Date().toISOString() } = {}) {
  if (!(registry instanceof PaymentProviderRegistry)) throw new PaymentContractError('REGISTRY_REQUIRED', 503);
  const provider = registry.get(intent?.providerKey);
  if (!provider) throw new PaymentContractError('PROVIDER_NOT_REGISTERED', 503);
  const session = await provider.createSession(intent);
  ownPlainObject(session, new Set(['providerSessionId', 'status']), 'INVALID_PROVIDER_SESSION');
  identifier(session.providerSessionId, 'INVALID_PROVIDER_SESSION');
  if (!INTENT_STATUSES.has(session.status)) throw new PaymentContractError('INVALID_PROVIDER_SESSION');
  return freeze({ intentId: intent.intentId, tenantId: intent.tenantId, providerKey: intent.providerKey, providerSessionId: session.providerSessionId, status: session.status, createdAt: now });
}

export async function verifyPaymentWebhook(registry, { providerKey, payload, signature, headers = {} }) {
  if (!(registry instanceof PaymentProviderRegistry)) throw new PaymentContractError('REGISTRY_REQUIRED', 503);
  const provider = registry.get(providerKey);
  if (!provider) throw new PaymentContractError('PROVIDER_NOT_REGISTERED', 503);
  if (!(typeof payload === 'string' || Buffer.isBuffer(payload)) || typeof signature !== 'string' || !signature) throw new PaymentContractError('INVALID_WEBHOOK_INPUT', 400);
  const event = await provider.verifyWebhook(payload, { signature, headers });
  ownPlainObject(event, new Set(['eventId', 'intentId', 'tenantId', 'type', 'status']), 'INVALID_WEBHOOK_EVENT');
  identifier(event.eventId, 'INVALID_WEBHOOK_EVENT');
  identifier(event.intentId, 'INVALID_WEBHOOK_EVENT');
  identifier(event.tenantId, 'INVALID_WEBHOOK_EVENT');
  if (typeof event.type !== 'string' || !IDENTIFIER.test(event.type) || !WEBHOOK_STATUSES.has(event.status)) throw new PaymentContractError('INVALID_WEBHOOK_EVENT');
  return freeze({ providerKey, eventId: event.eventId, intentId: event.intentId, tenantId: event.tenantId, type: event.type, status: event.status });
}

export async function acceptPaymentWebhook(store, event) {
  if (!store || typeof store.get !== 'function' || typeof store.put !== 'function') throw new PaymentContractError('WEBHOOK_STORE_REQUIRED', 503);
  identifier(event.providerKey, 'INVALID_WEBHOOK_EVENT');
  identifier(event.tenantId, 'INVALID_WEBHOOK_EVENT');
  identifier(event.eventId, 'INVALID_WEBHOOK_EVENT');
  const key = `${event.providerKey}:${event.tenantId}:${event.eventId}`;
  if (await store.get(key)) return freeze({ replay: true, event });
  await store.put(key, freeze({ event }));
  return freeze({ replay: false, event });
}

export function createRefund(input, { now = new Date().toISOString() } = {}) {
  ownPlainObject(input, new Set(['refundId', 'tenantId', 'providerKey', 'intentId', 'amountMinor', 'capturedAmountMinor', 'currency', 'reason', 'idempotencyKey']), 'INVALID_REFUND');
  for (const key of ['refundId', 'tenantId', 'providerKey', 'intentId', 'idempotencyKey']) identifier(input[key], `INVALID_${key.toUpperCase()}`);
  if (!Number.isSafeInteger(input.amountMinor) || input.amountMinor <= 0 || !Number.isSafeInteger(input.capturedAmountMinor) || input.amountMinor > input.capturedAmountMinor) throw new PaymentContractError('INVALID_REFUND_AMOUNT');
  if (typeof input.currency !== 'string' || !CURRENCY.test(input.currency) || !REFUND_REASONS.has(input.reason)) throw new PaymentContractError('INVALID_REFUND');
  if (typeof now !== 'string' || !now) throw new PaymentContractError('INVALID_TIME');
  return freeze({ refundId: input.refundId, tenantId: input.tenantId, providerKey: input.providerKey, intentId: input.intentId, amountMinor: input.amountMinor, currency: input.currency, reason: input.reason, idempotencyKey: input.idempotencyKey, status: 'pending', createdAt: now });
}

export class InMemoryPaymentStore {
  #values = new Map();
  async get(key) { return this.#values.get(key) ?? null; }
  async put(key, value) {
    if (this.#values.has(key)) throw new PaymentContractError('STORE_CONFLICT', 409);
    this.#values.set(key, value);
  }
}

export function createFakeSandboxProvider({ testKey = 'fake-sandbox-only-key' } = {}) {
  const key = 'fake_sandbox';
  const sign = (payload) => `sha256=${createHmac('sha256', testKey).update(payload).digest('hex')}`;
  return freeze({
    key,
    displayName: 'Synthetic sandbox provider',
    capabilities: freeze(['payment_intent', 'webhook', 'refund']),
    createSession: async (intent) => ({ providerSessionId: `fake_session_${intent.intentId}`, status: 'pending' }),
    verifyWebhook: async (payload, { signature }) => {
      const expected = sign(payload);
      const left = Buffer.from(signature);
      const right = Buffer.from(expected);
      if (left.length !== right.length || !timingSafeEqual(left, right)) throw new PaymentContractError('WEBHOOK_SIGNATURE_INVALID', 401);
      const parsed = JSON.parse(Buffer.isBuffer(payload) ? payload.toString('utf8') : payload);
      return parsed;
    },
    createRefund: async (refund) => ({ refundId: refund.refundId, status: 'pending' }),
    sign,
  });
}
