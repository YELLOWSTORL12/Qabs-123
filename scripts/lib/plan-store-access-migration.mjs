// Pure dry-run validator. It never connects to D1 or mutates any database.
// Caller must supply a reviewed mapping and a consistent, read-only snapshot.
export function planStoreAccessMigration({ stores, memberships, activeRoles, mappings }) {
  for (const [name, value] of Object.entries({stores, memberships, activeRoles, mappings})) {
    if (!Array.isArray(value)) throw new Error(`INVALID_${name.toUpperCase()}`);
  }
  const storeById = new Map();
  for (const store of stores) {
    if (!store?.id || !store?.tenant_id || storeById.has(store.id)) throw new Error('INVALID_STORE_SNAPSHOT');
    storeById.set(store.id, store);
  }
  const isMember = (tenant, user) => memberships.some(m => m?.tenant_id === tenant && m?.user_id === user);
  const isStaff = user => activeRoles.some(r => r?.user_id === user && r?.role === 'store_staff' && r?.revoked_at === null);
  const seen = new Set();
  const grants = [];
  for (const mapping of mappings) {
    const store = storeById.get(mapping?.store_id);
    if (!store || seen.has(mapping.store_id) || mapping.tenant_id !== store.tenant_id || mapping.reviewed !== true) throw new Error('INVALID_OR_UNREVIEWED_MAPPING');
    seen.add(mapping.store_id);
    if (!mapping.owner_id || !isMember(store.tenant_id, mapping.owner_id)) throw new Error('OWNER_NOT_IN_TENANT');
    grants.push({store_id: store.id, tenant_id: store.tenant_id, user_id: mapping.owner_id, role: 'owner'});
    if (!Array.isArray(mapping.staff_ids)) throw new Error('INVALID_STAFF_LIST');
    const people = new Set([mapping.owner_id]);
    for (const user of mapping.staff_ids) {
      if (typeof user !== 'string' || !user || people.has(user) || !isMember(store.tenant_id, user) || !isStaff(user)) throw new Error('INVALID_OR_INELIGIBLE_STAFF');
      people.add(user);
      grants.push({store_id: store.id, tenant_id: store.tenant_id, user_id: user, role: 'staff'});
    }
  }
  if (seen.size !== storeById.size) throw new Error('UNMAPPED_STORES');
  return grants.sort((a,b) => a.store_id.localeCompare(b.store_id) || a.role.localeCompare(b.role) || a.user_id.localeCompare(b.user_id));
}
