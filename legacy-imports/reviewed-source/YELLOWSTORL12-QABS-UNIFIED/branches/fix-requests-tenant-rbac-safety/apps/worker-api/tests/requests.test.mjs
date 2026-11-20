import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { DatabaseSync } from "node:sqlite";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import worker from "../src/index.ts";

const migrations = resolve(dirname(fileURLToPath(import.meta.url)),"../migrations");
class Statement {
  constructor(db,sql){this.db=db;this.sql=sql;this.values=[];}
  bind(...values){this.values=values;return this;}
  async first(){return this.db.prepare(this.sql).get(...this.values) ?? null;}
  async all(){return {results:this.db.prepare(this.sql).all(...this.values)};}
  async run(){return this.db.prepare(this.sql).run(...this.values);}
}
class TestD1 {
  constructor(){
    this.db=new DatabaseSync(":memory:");
    this.db.exec("PRAGMA foreign_keys=ON");
    for(const file of ["0001_core_schema.sql","0002_tenant_store_isolation.sql","0003_auth_security.sql","0004_platform_rbac.sql","0005_auth_action_tokens.sql","0006_auth_email_throttling.sql"])
      this.db.exec(readFileSync(resolve(migrations,file),"utf8"));
  }
  prepare(sql){return new Statement(this.db,sql);}
  async batch(statements){
    this.db.exec("BEGIN");
    try{
      const results=statements.map(s=>this.db.prepare(s.sql).run(...s.values));
      this.db.exec("COMMIT");
      return results.map(r=>({success:true,meta:{changes:Number(r.changes)}}));
    }catch(e){this.db.exec("ROLLBACK");throw e;}
  }
  close(){this.db.close();}
}
const origin="https://portal.example.test";
const req=(path,method="GET",data,cookie)=>new Request(origin+path,{
  method,
  headers:{
    ...(method==="GET"?{}:{"origin":origin,"content-type":"application/json"}),
    ...(cookie?{cookie}:{}),
  },
  body:data===undefined?undefined:JSON.stringify(data),
});
async function hash(value){
  const digest=await crypto.subtle.digest("SHA-256",new TextEncoder().encode(value));
  let s="";for(const b of new Uint8Array(digest))s+=String.fromCharCode(b);
  return btoa(s).replace(/=/g,"").replace(/\+/g,"-").replace(/\//g,"_");
}
async function prepareSeed(db){
  const expiry=new Date(Date.now()+3600000).toISOString();
  for(const [user,tenant,token] of [["user_a","tenant_a","session-token-a-12345678901234567890"],["user_b","tenant_b","session-token-b-12345678901234567890"]]){
    db.db.prepare("INSERT INTO users(id,email_normalized,full_name,password_hash,status,email_verified_at) VALUES(?,?,?,'test-hash','active',?)")
      .run(user,user+"@example.test",user,new Date().toISOString());
    db.db.prepare("INSERT INTO tenants(id,display_name,status) VALUES(?,?,'active')").run(tenant,tenant);
    db.db.prepare("INSERT INTO tenant_memberships(tenant_id,user_id,role,status) VALUES(?,?,'owner','active')").run(tenant,user);
    db.db.prepare("INSERT INTO sessions(id,user_id,token_hash,expires_at) VALUES(?,?,?,?)").run("session-"+user,user,await hash(token),expiry);
  }
}

test("requests API rejects missing sessions",async()=>{
  const DB=new TestD1();
  try{
    const response=await worker.fetch(req("/api/v1/requests"),{DB,APP_ORIGIN:origin});
    assert.equal(response.status,401);
  }finally{DB.close();}
});

test("customers can create and list only requests belonging to their server-derived tenant",async()=>{
  const DB=new TestD1();
  try{
    await prepareSeed(DB);
    const cookieA="__Host-qabs_session=session-token-a-12345678901234567890";
    const cookieB="__Host-qabs_session=session-token-b-12345678901234567890";
    const created=await worker.fetch(req("/api/v1/requests","POST",{serviceCode:"formation",payload:{companyName:"Example LLC",jurisdiction:"US"}},cookieA),{DB,APP_ORIGIN:origin});
    assert.equal(created.status,201);
    const record=(await created.json()).request;
    assert.equal(record.tenant_id,"tenant_a");
    assert.equal(record.service_code,"formation");
    const listA=await worker.fetch(req("/api/v1/requests","GET",undefined,cookieA),{DB,APP_ORIGIN:origin});
    const listB=await worker.fetch(req("/api/v1/requests","GET",undefined,cookieB),{DB,APP_ORIGIN:origin});
    assert.equal((await listA.json()).requests.length,1);
    assert.equal((await listB.json()).requests.length,0);
    assert.equal(DB.db.prepare("SELECT COUNT(*) AS n FROM service_requests WHERE tenant_id='tenant_b'").get().n,0);
  }finally{DB.close();}
});

test("requests API rejects client-supplied tenant IDs and unsupported services",async()=>{
  const DB=new TestD1();
  try{
    await prepareSeed(DB);
    const cookieA="__Host-qabs_session=session-token-a-12345678901234567890";
    const response=await worker.fetch(req("/api/v1/requests","POST",{tenantId:"tenant_b",serviceCode:"not-a-service",payload:{}},cookieA),{DB,APP_ORIGIN:origin});
    assert.equal(response.status,400);
    assert.equal(DB.db.prepare("SELECT COUNT(*) AS n FROM service_requests").get().n,0);
  }finally{DB.close();}
});


test("requests API rejects ambiguous multi-tenant membership instead of choosing an arbitrary tenant",async()=>{
  const DB=new TestD1();
  try{
    await prepareSeed(DB);
    DB.db.prepare("INSERT INTO tenants(id,display_name,status) VALUES('tenant_extra','Extra tenant','active')").run();
    DB.db.prepare("INSERT INTO tenant_memberships(tenant_id,user_id,role,status) VALUES('tenant_extra','user_a','owner','active')").run();
    const cookieA="__Host-qabs_session=session-token-a-12345678901234567890";
    const listed=await worker.fetch(req("/api/v1/requests","GET",undefined,cookieA),{DB,APP_ORIGIN:origin});
    assert.equal(listed.status,409);
    assert.equal((await listed.json()).error,"ACTIVE_TENANT_SELECTION_REQUIRED");
    const created=await worker.fetch(req("/api/v1/requests","POST",{serviceCode:"formation",payload:{description:"Test"}},cookieA),{DB,APP_ORIGIN:origin});
    assert.equal(created.status,409);
    assert.equal(DB.db.prepare("SELECT COUNT(*) AS n FROM service_requests").get().n,0);
  }finally{DB.close();}
});

test("support and compliance roles remain tenant-scoped; only platform admins can list all tenants",async()=>{
  const DB=new TestD1();
  try{
    await prepareSeed(DB);
    DB.db.prepare("INSERT INTO platform_role_assignments(user_id,role,status) VALUES('user_a','support_agent','active')").run();
    DB.db.prepare("INSERT INTO service_requests(id,tenant_id,service_code,status,payload_json) VALUES('req_b','tenant_b','formation','submitted','{}')").run();
    const cookieA="__Host-qabs_session=session-token-a-12345678901234567890";
    const listed=await worker.fetch(req("/api/v1/requests","GET",undefined,cookieA),{DB,APP_ORIGIN:origin});
    assert.equal(listed.status,200);
    const records=(await listed.json()).requests;
    assert.equal(records.length,0);
    assert.ok(records.every(record=>record.tenant_id==="tenant_a"));
    DB.db.prepare("INSERT INTO platform_role_assignments(user_id,role,status) VALUES('user_a','admin','active')").run();
    const adminList=await worker.fetch(req("/api/v1/requests","GET",undefined,cookieA),{DB,APP_ORIGIN:origin});
    assert.equal(adminList.status,200);
    assert.equal((await adminList.json()).requests.length,1);
  }finally{DB.close();}
});

test("requests API rejects client-supplied tenant or user identity fields",async()=>{
  const DB=new TestD1();
  try{
    await prepareSeed(DB);
    const cookieA="__Host-qabs_session=session-token-a-12345678901234567890";
    const response=await worker.fetch(req("/api/v1/requests","POST",{tenant_id:"tenant_b",userId:"user_b",serviceCode:"formation",payload:{description:"Hello"}},cookieA),{DB,APP_ORIGIN:origin});
    assert.equal(response.status,400);
    assert.equal((await response.json()).error,"UNSUPPORTED_REQUEST_FIELD");
    assert.equal(DB.db.prepare("SELECT COUNT(*) AS n FROM service_requests").get().n,0);
  }finally{DB.close();}
});


test("requests API requires a same-origin Origin header for writes",async()=>{
  const DB=new TestD1();
  try{
    await prepareSeed(DB);
    const cookieA="__Host-qabs_session=session-token-a-12345678901234567890";
    const response=await worker.fetch(new Request(origin+"/api/v1/requests",{
      method:"POST",
      headers:{"content-type":"application/json","cookie":cookieA},
      body:JSON.stringify({serviceCode:"formation",payload:{description:"No origin"}})
    }),{DB,APP_ORIGIN:origin});
    assert.equal(response.status,403);
    assert.equal((await response.json()).error,"ORIGIN_NOT_ALLOWED");
    assert.equal(DB.db.prepare("SELECT COUNT(*) AS n FROM service_requests").get().n,0);
  }finally{DB.close();}
});

test("requests API enforces the 6 KiB serialized payload limit",async()=>{
  const DB=new TestD1();
  try{
    await prepareSeed(DB);
    const cookieA="__Host-qabs_session=session-token-a-12345678901234567890";
    const response=await worker.fetch(req("/api/v1/requests","POST",{
      serviceCode:"formation",
      payload:{description:"x".repeat(6200)}
    },cookieA),{DB,APP_ORIGIN:origin});
    assert.equal(response.status,413);
    assert.equal((await response.json()).error,"REQUEST_PAYLOAD_TOO_LARGE");
    assert.equal(DB.db.prepare("SELECT COUNT(*) AS n FROM service_requests").get().n,0);
  }finally{DB.close();}
});
