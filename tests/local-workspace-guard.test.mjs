import {test} from 'node:test';
import assert from 'node:assert/strict';
import {inspectLocalWorkspace,isLocalSnapshotCurrent,writeLocalSnapshot} from '../src/utils/local-workspace-guard.mjs';
const key='workspace';
function storage(initial=null) {
  let value=initial, writes=0;
  return {getItem:()=>value, setItem:(_k,v)=>{writes++;value=v}, value:()=>value, writes:()=>writes, change:v=>{value=v}};
}
const good=JSON.stringify({schemaVersion:1,stores:[{id:'store'}],subscription:{status:'pending'},activeStoreId:'store'});
test('empty or supported data can be read and written',()=>{
 for(const original of [null,good]) {const s=storage(original), snap=inspectLocalWorkspace(s,key);assert.equal(snap.writable,true);const next=writeLocalSnapshot(s,key,snap,{schemaVersion:1,stores:[]});assert.equal(next.writable,true);assert.equal(s.writes(),1);assert.equal(s.value(),next.raw);}
});
test('malformed, future, or unrecognized data is retained byte-for-byte',()=>{
 for(const raw of ['{',JSON.stringify({schemaVersion:2,stores:[]}),JSON.stringify({schemaVersion:1,futureData:{x:1}}),JSON.stringify({schemaVersion:1,stores:'bad'}),JSON.stringify({schemaVersion:1,stores:[null]}),JSON.stringify({schemaVersion:1,subscription:[]}),JSON.stringify({schemaVersion:1,activeStoreId:3})]) {
   const s=storage(raw),snap=inspectLocalWorkspace(s,key);assert.equal(snap.writable,false);assert.equal(writeLocalSnapshot(s,key,snap,{schemaVersion:1}).writable,false);assert.equal(s.writes(),0);assert.equal(s.value(),raw);
 }
});
test('another tab change or deletion prevents an overwrite',()=>{
 for(const changed of ['changed',null]) {const s=storage(good),snap=inspectLocalWorkspace(s,key);s.change(changed);assert.equal(isLocalSnapshotCurrent(s,key,snap),false);assert.equal(writeLocalSnapshot(s,key,snap,{schemaVersion:1}).writable,false);assert.equal(s.value(),changed);assert.equal(s.writes(),0);}
});
test('a successful write advances the expected snapshot',()=>{
 const s=storage(good),a=inspectLocalWorkspace(s,key),b=writeLocalSnapshot(s,key,a,{schemaVersion:1,stores:[]});assert.equal(isLocalSnapshotCurrent(s,key,b),true);assert.equal(writeLocalSnapshot(s,key,b,{schemaVersion:1,stores:[{id:'next'}]}).writable,true);
});
test('storage access and quota failures fail closed',()=>{
 const denied={getItem(){throw Error('denied')},setItem(){throw Error('should not write')}};
 assert.equal(inspectLocalWorkspace(denied,key).writable,false);
 const quota={getItem:()=>null,setItem(){throw Error('quota')}};
 assert.equal(writeLocalSnapshot(quota,key,inspectLocalWorkspace(quota,key),{schemaVersion:1}).writable,false);
});
