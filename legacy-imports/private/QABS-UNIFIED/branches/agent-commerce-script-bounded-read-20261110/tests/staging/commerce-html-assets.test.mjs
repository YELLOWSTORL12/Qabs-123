import assert from 'node:assert/strict';
import test from 'node:test';
import { mapCommerceStaticAsset, rewriteCommerceHtmlAssets } from '../../source/staging/commerce-html-assets.mjs';

test('maps only explicitly scoped root static assets and preserves query/hash', () => {
  for (const [from,to] of [['/app.js?v=3','/recovered-commerce/app.js?v=3'],['/app.css#x','/recovered-commerce/app.css#x'],['/assets/qabs-logo.webp','/recovered-commerce/assets/qabs-logo.webp']]) assert.equal(mapCommerceStaticAsset(from),to);
  for (const value of ['/api/stores','/workspace','/login','/marketplace','https://example.test/assets/x','//example.test/assets/x','/assets/%2fsecret','/assets/%5csecret','/assets/../api','/recovered-commerce/app.js','relative.js',null]) assert.equal(mapCommerceStaticAsset(value),value);
});
test('registers narrowly scoped HTML handlers and rewrites matching attributes', () => {
  const callbacks = {};
  class FakeRewriter { on(selector,handler) { callbacks[selector]=handler;return this; } transform(response) { return response; } }
  const response = new Response('<html></html>',{headers:{'content-type':'text/html; charset=utf-8'}});
  assert.equal(rewriteCommerceHtmlAssets(response,FakeRewriter),response);
  const element = { value:'/assets/qabs-logo.webp',getAttribute(){return this.value},setAttribute(k,v){assert.equal(k,'src');this.value=v} };
  callbacks['img[src]'].element(element);assert.equal(element.value,'/recovered-commerce/assets/qabs-logo.webp');
  const link = {value:'/workspace',getAttribute(){return this.value},setAttribute(){throw Error('unexpected rewrite')}};
  callbacks['link[href]'].element(link);
  assert.deepEqual(Object.keys(callbacks).sort(),['img[src]','link[href]','script[src]']);
});
test('fails closed when HTML rewriter is unavailable and leaves non-HTML responses alone', async () => {
  const html = new Response('body',{headers:{'content-type':'text/html'}});
  const blocked = rewriteCommerceHtmlAssets(html,null);assert.equal(blocked.status,503);assert.equal(blocked.headers.get('cache-control'),'no-store');
  const json = new Response('{}',{headers:{'content-type':'application/json'}});assert.equal(rewriteCommerceHtmlAssets(json,null),json);
});
