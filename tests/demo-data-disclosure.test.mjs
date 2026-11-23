import test from 'node:test';
import assert from 'node:assert/strict';
import {readFile, mkdtemp, writeFile, rm} from 'node:fs/promises';
import {join} from 'node:path';
import {pathToFileURL} from 'node:url';
import {transform} from 'esbuild';
import React from 'react';
import {renderToStaticMarkup} from 'react-dom/server';

test('customer portal starts with local demo contents unmounted', async () => {
 const dir=await mkdtemp(new URL('.demo-test-',import.meta.url).pathname);
 try {
  const input=await readFile(new URL('../src/components/DemoDataDisclosure.tsx',import.meta.url),'utf8');
  const result=await transform(input,{loader:'tsx',format:'esm',jsx:'automatic'});
  const file=join(dir,'component.mjs');await writeFile(file,result.code);
  const {DemoDataDisclosure}=await import(pathToFileURL(file));
  for(const isAr of [true,false]){
   const html=renderToStaticMarkup(React.createElement(DemoDataDisclosure,{isAr},React.createElement('div',null,'synthetic-demo-record')));
   assert.match(html,/aria-expanded="false"/);assert.doesNotMatch(html,/synthetic-demo-record/);assert.match(html,/aria-controls="local-demo-portal"/);
  }
  assert.doesNotMatch(input,/localStorage\.(?:clear|removeItem|setItem)/);
 } finally {await rm(dir,{recursive:true,force:true})}
});

test('server sections stay outside the opt-in local demo disclosure',async()=>{
 const source=await readFile(new URL('../src/App.tsx',import.meta.url),'utf8');
 const stores=source.indexOf('<ServerStoreDrafts'), disclosure=source.indexOf('<DemoDataDisclosure'), demo=source.indexOf('<PortalView',disclosure);
 assert.ok(stores>=0&&stores<disclosure&&disclosure<demo);
 assert.match(source,/<DemoDataDisclosure key=\{user\.id\}/);
 assert.match(source,/ServerServiceRequests/);
});
