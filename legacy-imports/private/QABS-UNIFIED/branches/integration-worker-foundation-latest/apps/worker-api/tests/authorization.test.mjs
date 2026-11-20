import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { DatabaseSync } from "node:sqlite";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { canAccessPlatformPermission, hasPlatformRole, hasStoreRole, hasTenantRole } from "../src/auth/authorization.ts";

const migrations = resolve(dirname(fileURLToPath(import.meta.url)),"../migrations");
class Statement {
  constructor(db,sql) { this.db=db; this.sql=sql; this.values=[]; }
  bind(...values) { this.values=values; return this; }
  async first() { return this.db.prepare(this.sql).get(...this.values) ?? null; }
}
function database() {
  const db = new DatabaseSync(":memory:");
  db.exec("PRAGMA foreign_keys=ON");
  for (const file of ["0001_core_schema.sql","0002_tenant_store_isolation.sql","0003_auth_security.sql","0004_platform_rbac.sql"]) {
    db.exec(readFileSync(resolve(migrations,file),"utf8"));
  }
  db.exec(`
    INSERT INTO tenants(id,display_name,status) VALUES
      ('tenant_a','Tenant A','active'),('tenant_b','Tenant B','active');
    INSERT INTO users(id,email_normalized,full_name,password_hash,status,email_verified_at) VALUES
      ('user_a','a@example.test','User A','test','active','2026-11-14T00:00:00.000Z'),
      ('user_b','b@example.test','User B','test','active','2026-11-14T00:00:00.000Z'),\n      ('user_c','c@example.test','User C','test','active','2026-11-14T00:00:00.000Z');
    INSERT INTO tenant_memberships(tenant_id,user_id,role,status) VALUES
      ('tenant_a','user_a','owner','active'),
      ('tenant_b','user_b','owner','active');
    INSERT INTO stores(id,tenant_id,name,slug,status) VALUES
      ('store_a','tenant_a','Store A','store-a','active'),
      ('store_b','tenant_b','Store B','store-b','active');
    INSERT INTO store_memberships(tenant_id,store_id,user_id,role,status) VALUES
      ('tenant_a','store_a','user_a','owner','active');
  `);
  return {
    db,
    adapter: { prepare(sql) { return new Statement(db,sql); } },
  };
}

test("tenant roles are scoped to the authenticated user and active tenant", async () => {
  const {db,adapter}=database();
  try {
    assert.equal(await hasTenantRole(adapter,"user_a","tenant_a",["owner"]),true);
    assert.equal(await hasTenantRole(adapter,"user_a","tenant_b",["owner"]),false);
    assert.equal(await hasTenantRole(adapter,"user_a","tenant_a",["admin","super_admin"]),false);
    db.prepare("UPDATE tenant_memberships SET status='suspended' WHERE tenant_id='tenant_a' AND user_id='user_a'").run();
    assert.equal(await hasTenantRole(adapter,"user_a","tenant_a",["owner"]),false);
  } finally { db.close(); }
});

test("store roles require matching tenant, user membership, and allowed role", async () => {
  const {db,adapter}=database();
  try {
    assert.equal(await hasStoreRole(adapter,"user_a","tenant_a","store_a",["owner","manager"]),true);
    assert.equal(await hasStoreRole(adapter,"user_a","tenant_b","store_b",["owner"]),false);
    assert.equal(await hasStoreRole(adapter,"user_a","tenant_a","store_a",["viewer"]),false);
    assert.equal(await hasStoreRole(adapter,"user_b","tenant_a","store_a",["owner"]),false);
    db.prepare("UPDATE users SET email_verified_at=NULL WHERE id='user_a'").run();
    assert.equal(await hasStoreRole(adapter,"user_a","tenant_a","store_a",["owner"]),false);
  } finally { db.close(); }
});

test("platform roles and permissions require explicit active assignments", async () => {
  const {db,adapter}=database();
  try {
    assert.equal(await hasPlatformRole(adapter,"user_a",["admin","super_admin"]),false);
    assert.equal(await canAccessPlatformPermission(adapter,"user_a","platform:manage_roles"),false);
    db.prepare("INSERT INTO platform_role_assignments(user_id,role,status) VALUES('user_a','admin','active')").run();
    assert.equal(await hasPlatformRole(adapter,"user_a",["admin"]),true);
    assert.equal(await canAccessPlatformPermission(adapter,"user_a","requests:manage"),true);
    assert.equal(await canAccessPlatformPermission(adapter,"user_a","platform:manage_roles"),false);
    db.prepare("INSERT INTO platform_role_assignments(user_id,role,status) VALUES('user_b','super_admin','active')").run();
    assert.equal(await canAccessPlatformPermission(adapter,"user_b","platform:manage_roles"),true);
    db.prepare("UPDATE platform_role_assignments SET status='suspended' WHERE user_id='user_b'").run();
    assert.equal(await canAccessPlatformPermission(adapter,"user_b","platform:manage_roles"),false);
    db.prepare("UPDATE users SET email_verified_at=NULL WHERE id='user_a'").run();
    assert.equal(await hasPlatformRole(adapter,"user_a",["admin"]),false);
  } finally { db.close(); }
});
