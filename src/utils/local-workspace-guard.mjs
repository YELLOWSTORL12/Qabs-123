// This protects only the browser-local demo snapshot. It is not a database,
// backup, authentication, or an atomic multi-tab locking mechanism.
const arrays = [
  'companies', 'stores', 'products', 'orders', 'customers', 'discounts',
  'shippingZones', 'storePages', 'storeApps', 'storeTemplates', 'tickets',
  'staff', 'auditLogs', 'invoices', 'commissions', 'refunds'
];
const allowed = new Set(['schemaVersion', 'activeStoreId', 'subscription', ...arrays]);
const object = x => x !== null && typeof x === 'object' && !Array.isArray(x);

export function inspectLocalWorkspace(storage, key) {
  try {
    const raw = storage.getItem(key);
    if (raw === null) return { data: {}, raw, writable: true };
    const data = JSON.parse(raw);
    if (!object(data) || data.schemaVersion !== 1 ||
        Object.keys(data).some(k => !allowed.has(k)) ||
        (data.activeStoreId !== undefined && typeof data.activeStoreId !== 'string') ||
        (data.subscription !== undefined && !object(data.subscription)) ||
        arrays.some(k => data[k] !== undefined && (!Array.isArray(data[k]) || data[k].some(row => !object(row))))) {
      return { data: {}, raw, writable: false };
    }
    return { data, raw, writable: true };
  } catch {
    return { data: {}, raw: null, writable: false };
  }
}

export function isLocalSnapshotCurrent(storage, key, snapshot) {
  if (!snapshot.writable) return false;
  try { return storage.getItem(key) === snapshot.raw; } catch { return false; }
}

export function writeLocalSnapshot(storage, key, snapshot, data) {
  if (!isLocalSnapshotCurrent(storage, key, snapshot)) return { ...snapshot, writable: false };
  try {
    const raw = JSON.stringify(data);
    storage.setItem(key, raw);
    return { data, raw, writable: true };
  } catch {
    return { ...snapshot, writable: false };
  }
}
