import {test, after} from 'node:test';
import assert from 'node:assert/strict';
import {build} from 'esbuild';
import {mkdtemp, rm} from 'node:fs/promises';
import {join} from 'node:path';
import {tmpdir} from 'node:os';
import {pathToFileURL} from 'node:url';
import {inspectLocalWorkspace, writeLocalSnapshot} from '../src/utils/local-workspace-guard.mjs';

const dir=await mkdtemp(join(tmpdir(),'qabs-workspace-test-'));
const output=join(dir,'snapshot.mjs');
await build({entryPoints:['src/context/workspaceSnapshot.ts'],outfile:output,bundle:true,platform:'node',format:'esm',logLevel:'silent'});
const {accountWorkspaceKey,decodeWorkspace}=await import(pathToFileURL(output));
after(async()=>{ await rm(dir,{recursive:true,force:true}); });
function storage() {const data=new Map();return {getItem:k=>data.get(k)??null,setItem:(k,v)=>data.set(k,v)};}

test('verified account identifiers have separate scoped keys',()=>{
 assert.notEqual(accountWorkspaceKey('alice'),accountWorkspaceKey('bob'));
 assert.notEqual(accountWorkspaceKey('a/b'),accountWorkspaceKey('a%2Fb'));
 assert.throws(()=>accountWorkspaceKey('')); assert.throws(()=>accountWorkspaceKey('  '));
});

test('two accounts read and write separate snapshots without touching legacy data',()=>{
 const s=storage(), legacy=JSON.stringify({schemaVersion:1,stores:[{id:'legacy'}]});
 s.setItem('qabs_workspace_data_v1',legacy);
 const a=accountWorkspaceKey('alice'),b=accountWorkspaceKey('bob');
 writeLocalSnapshot(s,a,inspectLocalWorkspace(s,a),{schemaVersion:1,stores:[{id:'alice'}]});
 writeLocalSnapshot(s,b,inspectLocalWorkspace(s,b),{schemaVersion:1,stores:[{id:'bob'}]});
 assert.equal(inspectLocalWorkspace(s,a).data.stores[0].id,'alice');
 assert.equal(inspectLocalWorkspace(s,b).data.stores[0].id,'bob');
 assert.equal(s.getItem('qabs_workspace_data_v1'),legacy);
});

test('demo snapshots cannot claim live storefront or completed payment',()=>{
 const decoded=decodeWorkspace({schemaVersion:1,stores:[{id:'demo',status:'active',approvalStatus:'approved_published',paymentConnected:true,paymentApprovalStatus:'approved_active',domainVerified:true,domainStatus:'verified_active',totalRevenue:100}],orders:[{status:'paid'}],invoices:[{status:'paid'}]});
 assert.equal(decoded.stores[0].status,'draft');assert.equal(decoded.stores[0].paymentConnected,false);
 assert.equal(decoded.stores[0].domainVerified,false);assert.equal(decoded.stores[0].totalRevenue,0);
 assert.equal(decoded.orders[0].status,'processing');assert.equal(decoded.invoices[0].status,'pending');
});

test('unrecognized or changed snapshot is not overwritten',()=>{
 const s=storage(), key=accountWorkspaceKey('alice'),raw='{bad';s.setItem(key,raw);
 const snap=inspectLocalWorkspace(s,key);assert.equal(snap.writable,false);
 assert.equal(writeLocalSnapshot(s,key,snap,{schemaVersion:1}).writable,false);assert.equal(s.getItem(key),raw);
});
