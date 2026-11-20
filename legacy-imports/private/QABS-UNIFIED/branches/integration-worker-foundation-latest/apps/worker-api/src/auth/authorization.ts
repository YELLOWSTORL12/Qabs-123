export interface AuthorizationStatement {
  bind(...values: unknown[]): AuthorizationStatement;
  first<T = Record<string, unknown>>(): Promise<T | null>;
}
export interface AuthorizationDatabase {
  prepare(sql: string): AuthorizationStatement;
}

export type TenantRole = "owner" | "merchant" | "staff" | "support_agent" | "compliance_officer";
export type StoreRole = "owner" | "manager" | "editor" | "viewer";

/**
 * Server-side tenant membership check. Never accept tenantId or role from a
 * client as proof of authorization; call this with the authenticated user ID.
 */
export async function hasTenantRole(
  db: AuthorizationDatabase,
  userId: string,
  tenantId: string,
  allowedRoles: readonly TenantRole[],
): Promise<boolean> {
  if (!userId || !tenantId || allowedRoles.length === 0) return false;
  const placeholders = allowedRoles.map(() => "?").join(",");
  const row = await db.prepare(`
    SELECT 1 AS allowed
    FROM tenant_memberships tm
    JOIN tenants t ON t.id = tm.tenant_id
    JOIN users u ON u.id = tm.user_id
    WHERE tm.user_id = ? AND tm.tenant_id = ?
      AND tm.status = 'active' AND t.status = 'active'
      AND u.status = 'active' AND u.email_verified_at IS NOT NULL
      AND tm.role IN (${placeholders})
    LIMIT 1
  `).bind(userId, tenantId, ...allowedRoles).first<{ allowed: number }>();
  return row?.allowed === 1;
}

/** Server-side store authorization requires both active tenant and store membership. */
export async function hasStoreRole(
  db: AuthorizationDatabase,
  userId: string,
  tenantId: string,
  storeId: string,
  allowedRoles: readonly StoreRole[],
): Promise<boolean> {
  if (!userId || !tenantId || !storeId || allowedRoles.length === 0) return false;
  const placeholders = allowedRoles.map(() => "?").join(",");
  const row = await db.prepare(`
    SELECT 1 AS allowed
    FROM store_memberships sm
    JOIN tenant_memberships tm
      ON tm.tenant_id = sm.tenant_id AND tm.user_id = sm.user_id
    JOIN stores s
      ON s.id = sm.store_id AND s.tenant_id = sm.tenant_id
    JOIN users u ON u.id = sm.user_id
    JOIN tenants t ON t.id = sm.tenant_id
    WHERE sm.user_id = ? AND sm.tenant_id = ? AND sm.store_id = ?
      AND sm.status = 'active' AND tm.status = 'active'
      AND s.status IN ('draft','pending_review','approved','active')
      AND t.status = 'active' AND u.status = 'active'
      AND u.email_verified_at IS NOT NULL
      AND sm.role IN (${placeholders})
    LIMIT 1
  `).bind(userId, tenantId, storeId, ...allowedRoles).first<{ allowed: number }>();
  return row?.allowed === 1;
}

export type PlatformRole =
  | "customer" | "merchant" | "partner" | "staff"
  | "support_agent" | "compliance_officer" | "admin" | "super_admin";

export type PlatformPermission =
  | "platform:read"
  | "platform:manage_users"
  | "platform:manage_roles"
  | "requests:read_all"
  | "requests:manage"
  | "compliance:review"
  | "support:manage"
  | "stores:review"
  | "billing:read";

const PERMISSIONS: Readonly<Record<PlatformRole, readonly PlatformPermission[]>> = {
  customer: [],
  merchant: [],
  partner: [],
  staff: ["platform:read","requests:read_all"],
  support_agent: ["platform:read","requests:read_all","support:manage"],
  compliance_officer: ["platform:read","requests:read_all","compliance:review"],
  admin: ["platform:read","platform:manage_users","requests:read_all","requests:manage","compliance:review","support:manage","stores:review","billing:read"],
  super_admin: ["platform:read","platform:manage_users","platform:manage_roles","requests:read_all","requests:manage","compliance:review","support:manage","stores:review","billing:read"],
};

/** Platform roles are global assignments; they are never inferred from client input. */
export async function hasPlatformRole(
  db: AuthorizationDatabase,
  userId: string,
  allowedRoles: readonly PlatformRole[],
): Promise<boolean> {
  if (!userId || allowedRoles.length === 0) return false;
  const placeholders = allowedRoles.map(() => "?").join(",");
  const row = await db.prepare(`
    SELECT 1 AS allowed
    FROM platform_role_assignments pra
    JOIN users u ON u.id = pra.user_id
    WHERE pra.user_id = ? AND pra.status = 'active'
      AND u.status = 'active' AND u.email_verified_at IS NOT NULL
      AND pra.role IN (${placeholders})
    LIMIT 1
  `).bind(userId, ...allowedRoles).first<{ allowed: number }>();
  return row?.allowed === 1;
}

export async function canAccessPlatformPermission(
  db: AuthorizationDatabase,
  userId: string,
  permission: PlatformPermission,
): Promise<boolean> {
  const roles = (Object.keys(PERMISSIONS) as PlatformRole[])
    .filter(role => PERMISSIONS[role].includes(permission));
  return hasPlatformRole(db, userId, roles);
}
