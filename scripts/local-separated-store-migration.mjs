// Demonstration only: all bindings below are ephemeral Miniflare databases.
// This is not a remote migration tool and cannot establish production readiness.
import {createRequire} from 'node:module';
import {resolve} from 'node:path';
import assert from 'node:assert/strict';
import {planStoreAccessMigration} from './lib/plan-store-access-migration.mjs';
const require=createRequire(resolve(process.env.QABS_LOCAL_TEST_PACKAGE_ROOT || process.cwd(),'package.json'));
const {Miniflare}=require('miniflare');
const mf=new Miniflare({modules:true,script:'export default {fetch(){return new Response("local only")}}',compatibilityDate:'2026-08-06',d1Databases:{AUTH:'synthetic-auth-only',STORES:'synthetic-stores-only',RESTORE:'synthetic-restore-only'}});
const storeSchema=[
 'CREATE TABLE stores(id TEXT PRIMARY KEY, tenant_id TEXT NOT NULL, name TEXT NOT NULL)',
 "CREATE TABLE store_access(store_id TEXT NOT NULL REFERENCES stores(id), tenant_id TEXT NOT NULL, user_id TEXT NOT NULL, role TEXT NOT NULL CHECK(role IN ('owner','staff')), PRIMARY KEY(store_id,user_id))",
 'CREATE TABLE migration_audit(store_id TEXT NOT NULL, user_id TEXT NOT NULL, role TEXT NOT NULL)'
];
try {
 const auth=await mf.getD1Database('AUTH'),stores=await mf.getD1Database('STORES'),restore=await mf.getD1Database('RESTORE');
 await auth.batch([
  auth.prepare('CREATE TABLE memberships(tenant_id TEXT NOT NULL,user_id TEXT NOT NULL,PRIMARY KEY(tenant_id,user_id))'),
  auth.prepare('CREATE TABLE roles(user_id TEXT NOT NULL,role TEXT NOT NULL,revoked_at TEXT)'),
  auth.prepare("INSERT INTO memberships VALUES('t1','owner-a'),('t1','staff-b'),('t2','owner-c')"),
  auth.prepare("INSERT INTO roles VALUES('staff-b','store_staff',NULL)")
 ]);
 for(const db of [stores,restore])await db.batch(storeSchema.map(sql=>db.prepare(sql)));
 await stores.batch([stores.prepare("INSERT INTO stores VALUES('s1','t1','Synthetic A'),('s2','t2','Synthetic B')")]);
 // Explicit logical snapshot of these synthetic test tables, not a general D1 backup.
 const backup={stores:(await stores.prepare('SELECT * FROM stores ORDER BY id').all()).results,access:(await stores.prepare('SELECT * FROM store_access ORDER BY store_id,user_id').all()).results,audit:(await stores.prepare('SELECT * FROM migration_audit ORDER BY store_id,user_id').all()).results};
 await restore.batch(backup.stores.map(r=>restore.prepare('INSERT INTO stores VALUES(?1,?2,?3)').bind(r.id,r.tenant_id,r.name)));
 assert.deepEqual((await restore.prepare('SELECT * FROM stores ORDER BY id').all()).results,backup.stores);
 assert.deepEqual((await restore.prepare('SELECT * FROM store_access').all()).results,backup.access);
 const memberships=(await auth.prepare('SELECT * FROM memberships').all()).results,activeRoles=(await auth.prepare('SELECT * FROM roles').all()).results;
 const mappings=[{store_id:'s1',tenant_id:'t1',owner_id:'owner-a',staff_ids:['staff-b'],reviewed:true},{store_id:'s2',tenant_id:'t2',owner_id:'owner-c',staff_ids:[],reviewed:true}];
 assert.throws(()=>planStoreAccessMigration({stores:backup.stores,memberships,activeRoles,mappings:[mappings[0]]}),/UNMAPPED_STORES/);
 assert.throws(()=>planStoreAccessMigration({stores:backup.stores,memberships,activeRoles,mappings:[{...mappings[0],owner_id:'owner-c'},mappings[1]]}),/OWNER_NOT_IN_TENANT/);
 const plan=planStoreAccessMigration({stores:backup.stores,memberships,activeRoles,mappings});
 const statements=plan.flatMap(g=>[
  stores.prepare('INSERT INTO store_access(store_id,tenant_id,user_id,role) SELECT id,tenant_id,?1,?2 FROM stores WHERE id=?3 AND tenant_id=?4').bind(g.user_id,g.role,g.store_id,g.tenant_id),
  stores.prepare('INSERT INTO migration_audit(store_id,user_id,role) VALUES(?1,?2,?3)').bind(g.store_id,g.user_id,g.role)
 ]);
 const result=await stores.batch(statements);assert.ok(result.every(r=>r.meta.changes===1));
 const grants=(await stores.prepare('SELECT * FROM store_access ORDER BY store_id,role,user_id').all()).results;assert.deepEqual(grants,plan);
 await assert.rejects(()=>stores.batch([stores.prepare("INSERT INTO store_access VALUES('s1','t1','new-user','staff')"),stores.prepare("INSERT INTO store_access VALUES('s1','t1','owner-a','owner')")]));
 assert.equal((await stores.prepare("SELECT COUNT(*) AS n FROM store_access WHERE user_id='new-user'").first()).n,0);
 assert.equal((await restore.prepare('SELECT COUNT(*) AS n FROM store_access').first()).n,0);
 console.log('Local D1 demo: separated synthetic databases; pre-migration logical backup restored; reviewed owner/staff plan applied atomically; incomplete and cross-tenant mappings rejected; failure rolled back.');
} finally {await mf.dispose();}
