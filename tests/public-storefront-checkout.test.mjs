import { test } from 'node:test';
import assert from 'node:assert/strict';
import { DatabaseSync } from 'node:sqlite';
import { createPublicStorefrontHandler } from '../infrastructure/cloudflare/worker-template/src/publicStorefront.mjs';

function fixture(race=false) {
  const db=new DatabaseSync(':memory:');
  db.exec(`CREATE TABLE stores(id TEXT PRIMARY KEY,name TEXT,slug TEXT,status TEXT);
  CREATE TABLE store_products(id TEXT PRIMARY KEY,store_id TEXT,title TEXT,description TEXT,sku TEXT,category TEXT,product_type TEXT,price_cents INTEGER,stock INTEGER,currency TEXT,status TEXT,revision INTEGER,created_at TEXT,updated_at TEXT);
  CREATE TABLE store_customers(id TEXT PRIMARY KEY,store_id TEXT,name TEXT,email TEXT,country TEXT,orders_count INTEGER,total_spent_minor INTEGER,last_order_at TEXT,created_at TEXT,updated_at TEXT,UNIQUE(store_id,email));
  CREATE TABLE store_orders(id TEXT PRIMARY KEY,store_id TEXT,customer_id TEXT,order_number TEXT,customer_name TEXT,customer_email TEXT,customer_country TEXT,currency TEXT,subtotal_minor INTEGER,discount_minor INTEGER,shipping_minor INTEGER,tax_minor INTEGER,total_minor INTEGER,payment_gateway TEXT,payment_status TEXT,fulfillment_status TEXT,idempotency_key TEXT,created_at TEXT,updated_at TEXT,UNIQUE(store_id,idempotency_key));
  CREATE TABLE store_order_items(id TEXT PRIMARY KEY,order_id TEXT,product_id TEXT,title_snapshot TEXT,sku_snapshot TEXT,quantity INTEGER,unit_price_minor INTEGER,total_minor INTEGER,created_at TEXT);
  CREATE TABLE store_inventory_movements(id TEXT PRIMARY KEY,store_id TEXT,product_id TEXT,actor_user_id TEXT,quantity_delta INTEGER,reason TEXT,reference_type TEXT,reference_id TEXT,note TEXT,created_at TEXT);
  CREATE TABLE store_order_status_history(id TEXT PRIMARY KEY,order_id TEXT NOT NULL,actor_user_id TEXT,payment_status TEXT,fulfillment_status TEXT,note TEXT,created_at TEXT);
  INSERT INTO stores VALUES('store-1','Demo','demo','published');
  INSERT INTO store_products VALUES('aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa','store-1','Test','Demo','sku','cat','physical',2500,3,'SAR','published',0,'2026','2026');`);
  const api={prepare(sql){return {sql,args:[],bind(...args){this.args=args;return this;},async first(){return db.prepare(sql).get(...this.args) ?? null;},async all(){return {results:db.prepare(sql).all(...this.args)};}};},async batch(stmts){if(race)db.exec('UPDATE store_products SET stock=0');db.exec('BEGIN');try{for(const s of stmts)db.prepare(s.sql).run(...s.args);db.exec('COMMIT');}catch(e){db.exec('ROLLBACK');throw e;}}};
  const handler=createPublicStorefrontHandler({json:(body,status=200)=>({body,status}),readJson:async request=>request.json(),normalizeEmail:s=>s,originAllowed:()=>true});
  const req=()=>new Request('https://example.test/public/stores/demo/orders',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({customer_name:'Test User',customer_email:'test@example.test',customer_country:'SA',items:[{product_id:'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa',quantity:2}],idempotency_key:'test-idempotency-001'})});
  return {db,handler,api,req};
}
test('physical checkout creates one unpaid order and reserves stock',async()=>{const {db,handler,api,req}=fixture();const result=await handler(req(),{DB:api},'/public/stores/demo/orders');assert.equal(result.status,201);assert.equal(result.body.order.payment_status,'pending');assert.equal(db.prepare('SELECT stock FROM store_products').get().stock,1);assert.equal(db.prepare('SELECT COUNT(*) AS n FROM store_orders').get().n,1);const replay=await handler(req(),{DB:api},'/public/stores/demo/orders');assert.equal(replay.body.replayed,true);assert.equal(db.prepare('SELECT stock FROM store_products').get().stock,1);});
test('losing a stock race rolls back the order and item',async()=>{const {db,handler,api,req}=fixture(true);const result=await handler(req(),{DB:api},'/public/stores/demo/orders');assert.equal(result.status,409);assert.equal(db.prepare('SELECT COUNT(*) AS n FROM store_orders').get().n,0);assert.equal(db.prepare('SELECT COUNT(*) AS n FROM store_order_items').get().n,0);assert.equal(db.prepare('SELECT stock FROM store_products').get().stock,0);});
