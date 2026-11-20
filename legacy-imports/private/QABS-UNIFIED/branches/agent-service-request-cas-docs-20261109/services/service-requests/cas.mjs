const SAFE_IDEMPOTENCY_KEY = /^[A-Za-z0-9._:-]{8,128}$/;

export class ServiceRequestCasError extends Error {
  constructor(code) {
    super(code);
    this.name = 'ServiceRequestCasError';
    this.code = code;
  }
}

function required(value, code) {
  if (typeof value !== 'string' || value.length === 0) throw new ServiceRequestCasError(code);
  return value;
}

// Local-only per-isolate coordination. Durable CAS/idempotency belongs to the
// persistence boundary and is intentionally not implemented here.
export function createServiceRequestCoordinator({ maxEntries = 2048 } = {}) {
  const locks = new Map();
  const results = new Map();

  async function withLock(key, work) {
    const previous = locks.get(key) || Promise.resolve();
    let release;
    const current = new Promise((resolve) => { release = resolve; });
    const queued = previous.then(() => current);
    locks.set(key, queued);
    await previous;
    try {
      return await work();
    } finally {
      release();
      if (locks.get(key) === queued) locks.delete(key);
    }
  }

  return Object.freeze({
    async run({ tenantId, requestId, actorId, idempotencyKey, fingerprint, work }) {
      required(tenantId, 'INVALID_TENANT');
      required(requestId, 'INVALID_REQUEST');
      required(actorId, 'INVALID_ACTOR');
      if (typeof idempotencyKey !== 'string' || !SAFE_IDEMPOTENCY_KEY.test(idempotencyKey)) {
        throw new ServiceRequestCasError('INVALID_IDEMPOTENCY_KEY');
      }
      required(fingerprint, 'INVALID_FINGERPRINT');
      if (typeof work !== 'function') throw new ServiceRequestCasError('INVALID_WORK');
      const replayKey = `${tenantId}\u0000${requestId}\u0000${actorId}\u0000${idempotencyKey}`;
      const requestKey = `${tenantId}\u0000${requestId}`;
      return withLock(requestKey, async () => {
        const previous = results.get(replayKey);
        if (previous) {
          if (previous.fingerprint !== fingerprint) throw new ServiceRequestCasError('IDEMPOTENCY_CONFLICT');
          return { ...previous.result, replayed: true };
        }
        const result = await work();
        results.set(replayKey, { fingerprint, result: { ...result, replayed: false } });
        while (results.size > maxEntries) results.delete(results.keys().next().value);
        return { ...result, replayed: false };
      });
    },
  });
}

export const defaultServiceRequestCoordinator = createServiceRequestCoordinator();