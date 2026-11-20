import assert from 'node:assert/strict';
import test from 'node:test';
import { patchCommerceAppJsSource,rewriteCommerceAppJs } from '../../source/staging/commerce-app-js.mjs';
const a="const r=await fetch(path,{...opts,headers,credentials:'same-origin',cache:'no-store'});";
const b='const path=location.pathname;';
test('patches the expected API and page router sites exactly once',()=>{
 const p=patchCommerceAppJsSource(a+b);assert.match(p,/path\.startsWith\('\/api\/'\)/);assert.match(p,/location\.pathname\.slice\('\/recovered-commerce'\.length\)/);
 for(const s of ['',a,b,a+a+b,a+b+b])assert.throws(()=>patchCommerceAppJsSource(s));
});
test('fails closed on unrecognised script and non-GET methods',async()=>{
 const req=new Request('https://example.test/app.js');const r=await rewriteCommerceAppJs(new Response(a+b),req);assert.equal(r.status,503);assert.equal(r.headers.get('cache-control'),'no-store');
 const post=new Request('https://example.test/app.js',{method:'POST'});assert.equal((await rewriteCommerceAppJs(new Response(a+b),post)).status,405);
});
test('does not alter other paths or upstream failure responses',async()=>{
 const raw=new Response('unchanged');assert.equal(await rewriteCommerceAppJs(raw,new Request('https://example.test/other')),raw);
 const failed=new Response('missing',{status:404});assert.equal(await rewriteCommerceAppJs(failed,new Request('https://example.test/app.js')),failed);
});
test('bounds streamed bodies despite a false content-length and cancels upstream',async()=>{
 let pulls=0, canceled=false;
 const stream=new ReadableStream({pull(controller){pulls++;controller.enqueue(new Uint8Array(600*1024));},cancel(){canceled=true;}}, {highWaterMark:0});
 const response=await rewriteCommerceAppJs(new Response(stream,{headers:{'content-length':'1'}}),new Request('https://example.test/app.js'));
 assert.equal(response.status,503);assert.equal(response.headers.get('cache-control'),'no-store');assert.equal(pulls,2);assert.equal(canceled,true);
});
test('fails closed when the upstream stream errors',async()=>{
 const stream=new ReadableStream({pull(controller){controller.error(new Error('synthetic upstream failure'));}});
 const response=await rewriteCommerceAppJs(new Response(stream),new Request('https://example.test/app.js'));
 assert.equal(response.status,503);assert.equal(response.headers.get('cache-control'),'no-store');
});
test('consumes the exact size limit before rejecting an unknown digest',async()=>{
 let pulls=0, canceled=false;
 const stream=new ReadableStream({pull(controller){pulls++;if(pulls===1) controller.enqueue(new Uint8Array(1024*1024)); else controller.close();},cancel(){canceled=true;}},{highWaterMark:0});
 const response=await rewriteCommerceAppJs(new Response(stream),new Request('https://example.test/app.js'));
 assert.equal(response.status,503);assert.equal(pulls,2);assert.equal(canceled,false);
});
