import test from 'node:test';
import assert from 'node:assert/strict';
import {planStoreAccessMigration} from '../scripts/lib/plan-store-access-migration.mjs';
const fixture=()=>({stores:[{id:'s1',tenant_id:'t1'},{id:'s2',tenant_id:'t2'}], memberships:[{tenant_id:'t1',user_id:'a'},{tenant_id:'t1',user_id:'b'},{tenant_id:'t2',user_id:'c'}], activeRoles:[{user_id:'b',role:'store_staff',revoked_at:null}], mappings:[{store_id:'s1',tenant_id:'t1',owner_id:'a',staff_ids:['b'],reviewed:true},{store_id:'s2',tenant_id:'t2',owner_id:'c',staff_ids:[],reviewed:true}]});
test('store migration plan requires reviewed owners and eligible staff per tenant',()=>{
 const x=fixture();assert.deepEqual(planStoreAccessMigration(x),[{store_id:'s1',tenant_id:'t1',user_id:'a',role:'owner'},{store_id:'s1',tenant_id:'t1',user_id:'b',role:'staff'},{store_id:'s2',tenant_id:'t2',user_id:'c',role:'owner'}]);
});
test('store migration plan fails closed on incomplete or ambiguous mappings',()=>{
 for(const mutate of [x=>x.mappings.pop(),x=>x.mappings.push(x.mappings[0]),x=>x.mappings[0].reviewed=false,x=>x.mappings[0].tenant_id='t2',x=>x.mappings[0].owner_id='c',x=>x.mappings[0].staff_ids=['c'],x=>x.mappings[0].staff_ids=['a'],x=>x.activeRoles[0].revoked_at='2026-01-01']) {const x=fixture();mutate(x);assert.throws(()=>planStoreAccessMigration(x));}
});
