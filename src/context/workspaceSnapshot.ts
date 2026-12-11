import { INITIAL_COMPANIES, INITIAL_STORES, INITIAL_PRODUCTS, INITIAL_ORDERS, INITIAL_TICKETS, INITIAL_STAFF, INITIAL_AUDIT_LOGS, INITIAL_USER_SUBSCRIPTION, INITIAL_INVOICES, INITIAL_COMMISSIONS, INITIAL_REFUNDS, INITIAL_CUSTOMERS, INITIAL_DISCOUNTS, INITIAL_SHIPPING_ZONES, INITIAL_STORE_PAGES, INITIAL_STORE_APPS, INITIAL_STORE_TEMPLATES } from '../data/mockData.ts';

export function accountWorkspaceKey(id: string) {
  if (typeof id !== 'string' || !id.trim()) throw new Error('verified_account_id_required');
  return `qabs_workspace_data_v2:${encodeURIComponent(id)}`;
}

function read<T>(saved: Record<string, unknown>, key: string, fallback: T): T {
  if (saved.schemaVersion !== 1) return fallback;
  const value = saved[key];
  if (value === undefined || value === null) return fallback;
  if (Array.isArray(fallback)) return (Array.isArray(value) ? value : fallback) as T;
  if (typeof fallback === 'object') return (typeof value === 'object' && !Array.isArray(value) ? value : fallback) as T;
  return (typeof value === typeof fallback ? value : fallback) as T;
}

export function decodeWorkspace(saved: Record<string, unknown>) {
  const stores = read(saved, 'stores', INITIAL_STORES).map(store => ({...store,
    status: store.status === 'active' ? 'draft' as const : store.status,
    approvalStatus: store.approvalStatus === 'approved_published' ? 'draft' as const : store.approvalStatus,
    paymentConnected: false, paymentApprovalStatus: store.paymentApprovalStatus === 'approved_active' ? 'unconfigured' as const : store.paymentApprovalStatus,
    domainVerified: false, domainStatus: store.domainStatus === 'verified_active' ? 'pending_verification' as const : store.domainStatus, totalRevenue: 0
  }));
  const activeStoreId = typeof saved.activeStoreId === 'string' && stores.some(store => store.id === saved.activeStoreId) ? saved.activeStoreId : stores[0]?.id || INITIAL_STORES[0]?.id || 'store_01';
  const subscription = read(saved, 'subscription', INITIAL_USER_SUBSCRIPTION);
  return {
    companies: read(saved, 'companies', INITIAL_COMPANIES), stores, activeStoreId,
    products: read(saved, 'products', INITIAL_PRODUCTS),
    orders: read(saved, 'orders', INITIAL_ORDERS).map(order => ({...order, status: order.status === 'paid' || order.status === 'refunded' ? 'processing' as const : order.status})),
    customers: read(saved, 'customers', INITIAL_CUSTOMERS), discounts: read(saved, 'discounts', INITIAL_DISCOUNTS),
    shippingZones: read(saved, 'shippingZones', INITIAL_SHIPPING_ZONES), storePages: read(saved, 'storePages', INITIAL_STORE_PAGES),
    storeApps: read(saved, 'storeApps', INITIAL_STORE_APPS), storeTemplates: read(saved, 'storeTemplates', INITIAL_STORE_TEMPLATES),
    tickets: read(saved, 'tickets', INITIAL_TICKETS), staff: read(saved, 'staff', INITIAL_STAFF), auditLogs: read(saved, 'auditLogs', INITIAL_AUDIT_LOGS),
    subscription: {...subscription, status: (subscription.status as string) === 'active' ? 'pending' as const : subscription.status},
    invoices: read(saved, 'invoices', INITIAL_INVOICES).map(invoice => ({...invoice, status: (invoice.status as string) === 'paid' ? 'pending' as const : invoice.status})),
    commissions: read(saved, 'commissions', INITIAL_COMMISSIONS).map(commission => ({...commission, status: (commission.status as string) === 'settled' ? 'pending' as const : commission.status})),
    refunds: read(saved, 'refunds', INITIAL_REFUNDS).map(refund => ({...refund, status: (refund.status as string) === 'processed' ? 'requested' as const : refund.status}))
  };
}
