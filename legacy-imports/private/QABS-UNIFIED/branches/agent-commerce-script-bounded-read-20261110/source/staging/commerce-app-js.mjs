// Exact-version experiment only. Not deployment-ready; other paths, cookies,
// navigation, provider flows and isolation require independent review.
const EXPECTED_SHA256 = '90cabfc36030b8b1187c13f209288bce6ab3cbd9d44a763af3bb98b1cd230df0';
const MAX_BYTES = 1024 * 1024;
const API_MARKER = "const r=await fetch(path,{...opts,headers,credentials:'same-origin',cache:'no-store'});";
const ROUTER_MARKER = 'const path=location.pathname;';
const API_PATCH = "const r=await fetch(typeof path==='string'&&path.startsWith('/api/')?'/recovered-commerce'+path:path,{...opts,headers,credentials:'same-origin',cache:'no-store'});";
const ROUTER_PATCH = "const path=location.pathname==='/recovered-commerce'?'/':location.pathname.startsWith('/recovered-commerce/')?location.pathname.slice('/recovered-commerce'.length):location.pathname;";
export function patchCommerceAppJsSource(source) {
  if (source.split(API_MARKER).length !== 2 || source.split(ROUTER_MARKER).length !== 2) throw new Error('unexpected Commerce JavaScript markers');
  return source.replace(API_MARKER,API_PATCH).replace(ROUTER_MARKER,ROUTER_PATCH);
}
// Bound the stream while reading: Content-Length is not authoritative and
// arrayBuffer() would buffer the entire body before checking its size.
async function readBounded(body) {
  if (!body) return new Uint8Array(0);
  const reader = body.getReader();
  const bytes = new Uint8Array(MAX_BYTES);
  let size = 0;
  try {
    while (true) {
      const { done, value } = await reader.read();
      if (done) break;
      if (!(value instanceof Uint8Array) || value.byteLength > MAX_BYTES - size) {
        void reader.cancel().catch(() => {});
        throw new Error('body too large or invalid');
      }
      bytes.set(value, size);
      size += value.byteLength;
    }
  } finally { reader.releaseLock(); }
  return bytes.subarray(0, size);
}
export async function rewriteCommerceAppJs(response, request) {
  const url = new URL(request.url);
  if (url.pathname !== '/app.js') return response;
  if (request.method !== 'GET') return new Response('Method not allowed',{status:405,headers:{allow:'GET','cache-control':'no-store'}});
  if (response.status !== 200) return response;
  let bytes;
  try { bytes = await readBounded(response.body); }
  catch { return new Response('Unsupported Commerce JavaScript',{status:503,headers:{'cache-control':'no-store'}}); }
  const digest = new Uint8Array(await crypto.subtle.digest('SHA-256',bytes));
  const hex = Array.from(digest, n => n.toString(16).padStart(2,'0')).join('');
  if (hex !== EXPECTED_SHA256) return new Response('Unsupported Commerce JavaScript',{status:503,headers:{'cache-control':'no-store'}});
  let patched;
  try { patched = patchCommerceAppJsSource(new TextDecoder('utf-8',{fatal:true}).decode(bytes)); }
  catch { return new Response('Unsupported Commerce JavaScript',{status:503,headers:{'cache-control':'no-store'}}); }
  const headers = new Headers(response.headers);
  for (const key of ['content-length','content-encoding','etag','last-modified']) headers.delete(key);
  headers.set('cache-control','no-store');
  return new Response(patched,{status:200,headers});
}
