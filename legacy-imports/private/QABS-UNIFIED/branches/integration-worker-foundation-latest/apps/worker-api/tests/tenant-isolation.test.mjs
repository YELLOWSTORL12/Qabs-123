import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { dirname, resolve } from "node:path";
import { DatabaseSync } from "node:sqlite";
import test from "node:test";

const here = dirname(fileURLToPath(import.meta.url));
const migrationsDir = resolve(here, "../migrations");
const migrationFiles = [
  "0001_core_schema.sql",
  "0002_tenant_store_isolation.sql",
];

function createDatabase() {
  const db = new DatabaseSync(":memory:");
  db.exec("PRAGMA foreign_keys = ON;");
  for (const file of migrationFiles) {
    db.exec(readFileSync(resolve(migrationsDir, file), "utf8"));
  }
  return db;
}

function seedTwoTenants(db) {
  db.exec(`
    INSERT INTO tenants (id, display_name) VALUES ('tenant_a', 'Tenant A'), ('tenant_b', 'Tenant B');
    INSERT INTO users (id, email_normalized, full_name, password_hash, status)
      VALUES
        ('user_a', 'a@example.test', 'User A', 'test-hash-a', 'active'),
        ('user_b', 'b@example.test', 'User B', 'test-hash-b', 'active');
    INSERT INTO tenant_memberships (tenant_id, user_id, role, status)
      VALUES
        ('tenant_a', 'user_a', 'owner', 'active'),
        ('tenant_b', 'user_b', 'owner', 'active');
    INSERT INTO stores (id, tenant_id, name, slug, status)
      VALUES
        ('store_a', 'tenant_a', 'Store A', 'store-a', 'draft'),
        ('store_b', 'tenant_b', 'Store B', 'store-b', 'draft');
    INSERT INTO store_memberships (tenant_id, store_id, user_id, role, status)
      VALUES ('tenant_a', 'store_a', 'user_a', 'owner', 'active');
  `);
}

test("tenant/store ownership constraints reject cross-tenant relationships", () => {
  const db = createDatabase();
  try {
    seedTwoTenants(db);

    db.prepare(`
      INSERT INTO products (id, tenant_id, store_id, title, price_minor)
      VALUES (?, ?, ?, ?, ?)
    `).run("product_a", "tenant_a", "store_a", "Valid product", 1200);

    assert.throws(
      () => db.prepare(`
        INSERT INTO products (id, tenant_id, store_id, title, price_minor)
        VALUES (?, ?, ?, ?, ?)
      `).run("product_cross", "tenant_a", "store_b", "Cross-tenant product", 1200),
      /TENANT_STORE_MISMATCH/
    );

    assert.throws(
      () => db.prepare(`
        INSERT INTO store_memberships (tenant_id, store_id, user_id, role)
        VALUES (?, ?, ?, ?)
      `).run("tenant_a", "store_b", "user_a", "viewer"),
      /FOREIGN KEY constraint failed/
    );

    db.prepare(`
      INSERT INTO orders (id, tenant_id, store_id, order_number, total_minor)
      VALUES (?, ?, ?, ?, ?)
    `).run("order_a", "tenant_a", "store_a", "A-100", 2500);

    assert.throws(
      () => db.prepare(`
        INSERT INTO orders (id, tenant_id, store_id, order_number, total_minor)
        VALUES (?, ?, ?, ?, ?)
      `).run("order_cross", "tenant_a", "store_b", "A-101", 2500),
      /FOREIGN KEY constraint failed/
    );

    db.prepare(`
      INSERT INTO store_customers (id, tenant_id, store_id, email_normalized)
      VALUES (?, ?, ?, ?)
    `).run("customer_a", "tenant_a", "store_a", "buyer@example.test");

    assert.throws(
      () => db.prepare(`
        INSERT INTO store_customers (id, tenant_id, store_id, email_normalized)
        VALUES (?, ?, ?, ?)
      `).run("customer_cross", "tenant_a", "store_b", "buyer@example.test"),
      /FOREIGN KEY constraint failed/
    );

    assert.equal(
      db.prepare("SELECT COUNT(*) AS count FROM products WHERE tenant_id = 'tenant_a' AND store_id = 'store_a'").get().count,
      1
    );
  } finally {
    db.close();
  }
});

test("store file metadata requires owner membership in the same tenant", () => {
  const db = createDatabase();
  try {
    seedTwoTenants(db);

    db.prepare(`
      INSERT INTO store_files (id, tenant_id, store_id, owner_user_id, object_key, content_type, size_bytes)
      VALUES (?, ?, ?, ?, ?, ?, ?)
    `).run("file_a", "tenant_a", "store_a", "user_a", "private/tenant_a/store_a/file_a", "application/pdf", 128);

    assert.throws(
      () => db.prepare(`
        INSERT INTO store_files (id, tenant_id, store_id, owner_user_id, object_key, content_type, size_bytes)
        VALUES (?, ?, ?, ?, ?, ?, ?)
      `).run("file_cross", "tenant_a", "store_b", "user_a", "private/tenant_a/store_b/file_cross", "application/pdf", 128),
      /FOREIGN KEY constraint failed/
    );

    assert.throws(
      () => db.prepare(`
        INSERT INTO store_files (id, tenant_id, store_id, owner_user_id, object_key, content_type, size_bytes)
        VALUES (?, ?, ?, ?, ?, ?, ?)
      `).run("file_wrong_owner", "tenant_a", "store_a", "user_b", "private/tenant_a/store_a/file_wrong_owner", "application/pdf", 128),
      /FOREIGN KEY constraint failed/
    );
  } finally {
    db.close();
  }
});


test("product updates cannot reassign a record across tenant/store boundaries", () => {
  const db = createDatabase();
  try {
    seedTwoTenants(db);
    db.prepare(`
      INSERT INTO products (id, tenant_id, store_id, title, price_minor)
      VALUES (?, ?, ?, ?, ?)
    `).run("product_update", "tenant_a", "store_a", "Owned product", 1200);

    assert.throws(
      () => db.prepare(`
        UPDATE products SET tenant_id = ?, store_id = ? WHERE id = ?
      `).run("tenant_a", "store_b", "product_update"),
      /TENANT_STORE_MISMATCH/
    );

    assert.throws(
      () => db.prepare(`
        UPDATE products SET tenant_id = ?, store_id = ? WHERE id = ?
      `).run("tenant_b", "store_b", "product_update"),
      /PRODUCT_TENANT_IMMUTABLE/
    );

    const row = db.prepare("SELECT tenant_id, store_id FROM products WHERE id = ?").get("product_update");
    assert.deepEqual({ ...row }, { tenant_id: "tenant_a", store_id: "store_a" });
  } finally {
    db.close();
  }
});

test("store membership roles and tenant ownership are constrained", () => {
  const db = createDatabase();
  try {
    seedTwoTenants(db);

    assert.throws(
      () => db.prepare(`
        INSERT INTO store_memberships (tenant_id, store_id, user_id, role)
        VALUES (?, ?, ?, ?)
      `).run("tenant_a", "store_a", "user_a", "super_admin"),
      /CHECK constraint failed/
    );

    assert.throws(
      () => db.prepare(`
        INSERT INTO store_memberships (tenant_id, store_id, user_id, role)
        VALUES (?, ?, ?, ?)
      `).run("tenant_b", "store_a", "user_b", "viewer"),
      /FOREIGN KEY constraint failed/
    );

    assert.equal(
      db.prepare("SELECT COUNT(*) AS count FROM store_memberships WHERE store_id = 'store_a'").get().count,
      1
    );
  } finally {
    db.close();
  }
});
