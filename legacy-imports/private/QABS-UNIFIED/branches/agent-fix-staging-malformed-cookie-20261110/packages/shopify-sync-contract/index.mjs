import { createHmac, timingSafeEqual } from 'node:crypto';

const IDENTIFIER = /^[A-Za-z0-9._:-]{1,128}$/;
const SHOP_DOMAIN = /^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.myshopify\.com$/;
const TOPIC = /^[a-z0-9_]+\/[a-z0-9_]+$/;
const ACTIONS = new Set(['upsert', 'delete']);

function ownPlainObject(value, allowed, code) {
  if (!value || typeof value !== 'object' || Array.isArray(value)) throw new ShopifySyncContractError(code, 400);
  const keys = Reflect.ownKeys(value);
  if (keys.some((key) => typeof key !== 'string' || !allowed.has(key))) throw new ShopifySyncContractError(code, 400);
  for (const key of keys) {
    const descriptor = Object.getOwnPropertyDescriptor(value, key);
    if (!descriptor || !Object.prototype.hasOwnProperty.call(descriptor, 'value')) throw new ShopifySyncContractError('ACCESSOR_INPUT', 400);
  }
  return value;
}

function identifier(value, code) {
  if (typeof value !== 'string' || !IDENTIFIER.test(value)) throw new ShopifySyncContractError(code, 400);
  return value;
}

function safeEqualBase64(actual, expected) {
  const left = Buffer.from(actual, 'base64');
  const right = Buffer.from(expected, 'base64');
  return left.length > 0 && left.length === right.length && timingSafeEqual(left, right);
}

export class ShopifySyncContractError extends Error {
  constructor(code, status = 400) {
    super(code);
    this.name = 'ShopifySyncContractError';
    this.code = code;
    this.status = status;
  }
}

export function signShopifyWebhookForTest(rawBody, testKey = 'local-test-only') {
  if (!(typeof rawBody === 'string' || Buffer.isBuffer(rawBody)) || typeof testKey !== 'string' || !testKey) {
    throw new ShopifySyncContractError('INVALID_HMAC_INPUT');
  }
  return createHmac('sha256', testKey).update(rawBody).digest('base64');
}

export function verifyShopifyWebhookHmac(rawBody, signature, testKey) {
  if (!(typeof rawBody === 'string' || Buffer.isBuffer(rawBody)) || typeof signature !== 'string' || !signature || typeof testKey !== 'string' || !testKey) {
    throw new ShopifySyncContractError('INVALID_HMAC_INPUT');
  }
  const expected = signShopifyWebhookForTest(rawBody, testKey);
  if (!safeEqualBase64(signature, expected)) throw new ShopifySyncContractError('WEBHOOK_SIGNATURE_INVALID', 401);
  return Object.freeze({ verified: true });
}

export function createShopifySyncEvent(input) {
  ownPlainObject(input, new Set(['eventId', 'tenantId', 'shopDomain', 'topic', 'resourceId', 'action', 'occurredAt', 'idempotencyKey', 'payloadDigest']), 'INVALID_SYNC_EVENT');
  for (const key of ['eventId', 'tenantId', 'resourceId', 'idempotencyKey', 'payloadDigest']) identifier(input[key], `INVALID_${key.toUpperCase()}`);
  if (typeof input.shopDomain !== 'string' || !SHOP_DOMAIN.test(input.shopDomain)) throw new ShopifySyncContractError('INVALID_SHOP_DOMAIN');
  if (typeof input.topic !== 'string' || !TOPIC.test(input.topic)) throw new ShopifySyncContractError('INVALID_TOPIC');
  if (!ACTIONS.has(input.action)) throw new ShopifySyncContractError('INVALID_ACTION');
  if (typeof input.occurredAt !== 'string' || !input.occurredAt) throw new ShopifySyncContractError('INVALID_TIME');
  return Object.freeze({
    eventId: input.eventId,
    tenantId: input.tenantId,
    shopDomain: input.shopDomain,
    topic: input.topic,
    resourceId: input.resourceId,
    action: input.action,
    occurredAt: input.occurredAt,
    idempotencyKey: input.idempotencyKey,
    payloadDigest: input.payloadDigest,
  });
}

export async function acceptShopifySyncEvent(store, event) {
  if (!store || typeof store.get !== 'function' || typeof store.put !== 'function') throw new ShopifySyncContractError('SYNC_STORE_REQUIRED', 503);
  const normalized = createShopifySyncEvent(event);
  const key = `${normalized.tenantId}:${normalized.shopDomain}:${normalized.eventId}`;
  const fingerprint = JSON.stringify([normalized.topic, normalized.resourceId, normalized.action, normalized.payloadDigest]);
  const previous = await store.get(key);
  if (previous) {
    if (previous.fingerprint !== fingerprint) throw new ShopifySyncContractError('SYNC_EVENT_CONFLICT', 409);
    return Object.freeze({ replay: true, event: previous.event });
  }
  await store.put(key, Object.freeze({ fingerprint, event: normalized }));
  return Object.freeze({ replay: false, event: normalized });
}

export class InMemoryShopifySyncStore {
  #values = new Map();
  async get(key) { return this.#values.get(key) ?? null; }
  async put(key, value) {
    if (this.#values.has(key)) throw new ShopifySyncContractError('SYNC_STORE_CONFLICT', 409);
    this.#values.set(key, value);
  }
}
