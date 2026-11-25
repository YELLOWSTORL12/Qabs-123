// Synthetic local D1 only. No remote bindings, credentials, or migrations.
import {createRequire} from 'node:module';
import {resolve} from 'node:path';
import {readFile} from 'node:fs/promises';
import assert from 'node:assert/strict';
import {AUTH_SCHEMA} from '../infrastructure/cloudflare/workers/qabs-isolated-staging-worker-staging/auth.mjs';
const require=createRequire(resolve(process.env.QABS_LOCAL_TEST_PACKAGE_ROOT || process.cwd(),'package.json'));
const {Miniflare}=require('miniflare');
const mf=new Miniflare({modules:true,script:'export default {fetch(){return new Response("local")}}',compatibilityDate:'2026-08-06',d1Databases:{DB:'synthetic-role-migration-only'}});
const statements=s=>s.replace(/^\s*--.*$/gm,'').split(';').map(x=>x.trim()).filter(Boolean);
try {
 const db=await mf.getD1Database('DB');
 const legacy=AUTH_SCHEMA.replace("'staff', 'partner', 'store_owner', 'store_staff', ",'');
 await db.batch(statements(legacy).map(s=>db.prepare(s)));
 await db.prepare("INSERT INTO staging_users(id,email,password_hash,role,created_at) VALUES ('u','u@example.invalid','x','customer','2026-01-01')").run();
 await db.prepare("INSERT INTO staging_user_role_grants(grant_id,user_id,role,granted_at,reason) VALUES ('old','u','admin','2026-01-01','legacy')").run();
 const migration=await readFile(new URL('../infrastructure/cloudflare/workers/qabs-isolated-staging-worker-staging/migrations/0002_seven_role_grants.sql',import.meta.url),'utf8');
 await db.batch(statements(migration).map(s=>db.prepare(s)));
 assert.equal((await db.prepare("SELECT role FROM staging_user_role_grants WHERE grant_id='old'").first()).role,'admin');
 for(const role of ['staff','partner','store_owner','store_staff']) await db.prepare("INSERT INTO staging_user_role_grants(grant_id,user_id,role,granted_at,reason) VALUES (?1,'u',?2,'2026-01-01','synthetic')").bind(role,role).run();
 await assert.rejects(()=>db.prepare("INSERT INTO staging_user_role_grants(grant_id,user_id,role,granted_at,reason) VALUES ('x','u','root','2026-01-01','synthetic')").run(),/CHECK constraint failed/i);
 console.log('Synthetic D1 role migration: legacy grant preserved, seven roles accepted, unknown role rejected.');
} finally {await mf.dispose();}
