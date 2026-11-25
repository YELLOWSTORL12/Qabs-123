import test from 'node:test';
import assert from 'node:assert/strict';
import {hasServicePermission,SERVICE_REVIEW_PERMISSION,SERVICE_READ_ALL_PERMISSION} from '../infrastructure/cloudflare/workers/qabs-digital-portal-staging/service-permissions.mjs';
function dbWith(rows){return{prepare(sql){return{bind(...args){return{first:async()=>rows.find(r=>r.workspace_id===args[0]&&r.user_id===args[1]&&r.permission===args[2])||null}}}}}}
test('team membership alone is not a review grant',async()=>{assert.equal(await hasServicePermission(dbWith([]),'w1','staff1',SERVICE_REVIEW_PERMISSION),false)});
test('explicit reviewer grant permits review only in its workspace',async()=>{const db=dbWith([{workspace_id:'w1',user_id:'staff1',permission:SERVICE_REVIEW_PERMISSION}]);assert.equal(await hasServicePermission(db,'w1','staff1',SERVICE_REVIEW_PERMISSION),true);assert.equal(await hasServicePermission(db,'w2','staff1',SERVICE_REVIEW_PERMISSION),false)});
test('read-all is distinct from review and unknown permissions fail closed',async()=>{const db=dbWith([{workspace_id:'w1',user_id:'staff1',permission:SERVICE_READ_ALL_PERMISSION}]);assert.equal(await hasServicePermission(db,'w1','staff1',SERVICE_REVIEW_PERMISSION),false);assert.equal(await hasServicePermission(db,'w1','staff1','admin'),false)});
