import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import initSqlJs from 'sql.js';
import {createRequire} from 'node:module';
import {AUTH_SCHEMA} from '../infrastructure/cloudflare/workers/qabs-isolated-staging-worker-staging/auth.mjs';
const require=createRequire(import.meta.url);
const SQL=await initSqlJs({locateFile:f=>require.resolve('sql.js/dist/'+f)});
test('local role migration preserves legacy grants and accepts exactly allowed roles',async()=>{
 const db=new SQL.Database(); db.run('PRAGMA foreign_keys=ON');
 const legacy=AUTH_SCHEMA.replace("'staff', 'partner', 'store_owner', 'store_staff', ",'');db.run(legacy);
 db.run("INSERT INTO staging_users(id,email,password_hash,role,created_at) VALUES ('u','u@example.invalid','x','customer','2026-01-01')");
 db.run("INSERT INTO staging_user_role_grants(grant_id,user_id,role,granted_at,reason) VALUES ('old','u','admin','2026-01-01','legacy')");
 const migration=await readFile(new URL('../infrastructure/cloudflare/workers/qabs-isolated-staging-worker-staging/migrations/0002_seven_role_grants.sql',import.meta.url),'utf8');db.run('BEGIN TRANSACTION');db.run(migration);db.run('COMMIT');
 assert.equal(db.exec("SELECT role FROM staging_user_role_grants WHERE grant_id='old'")[0].values[0][0],'admin');
 for(const role of ['staff','partner','store_owner','store_staff'])db.run("INSERT INTO staging_user_role_grants(grant_id,user_id,role,granted_at,reason) VALUES (?,?,?,'2026-01-01','synthetic')",[role,'u',role]);
 assert.throws(()=>db.run("INSERT INTO staging_user_role_grants(grant_id,user_id,role,granted_at,reason) VALUES ('x','u','root','2026-01-01','synthetic')"),/CHECK constraint failed/i);
 db.close();
});
