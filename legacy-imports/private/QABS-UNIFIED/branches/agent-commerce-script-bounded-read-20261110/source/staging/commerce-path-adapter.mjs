import { rewriteCommerceAppJs } from './commerce-app-js.mjs';
import { rewriteCommerceHtmlAssets } from './commerce-html-assets.mjs';

// Local routing building block, not a complete deployment wrapper.
// Navigation/JS root paths, cookies, auth, provider flows, and deployment isolation
// require separate integration review before use in a hosted environment.
const PREFIX = '/recovered-commerce';

export function mapCommerceRequest(request) {
  const url = new URL(request.url);
  const path = url.pathname;
  if (path !== PREFIX && !path.startsWith(`${PREFIX}/`)) return null;
  const suffix = path.slice(PREFIX.length) || '/';
  // Do not interpret path data as a URL authority or permit encoded separators.
  if (suffix.startsWith('//') || /%(?:2f|5c)/i.test(suffix) || suffix.includes('\\')) return null;
  url.pathname = suffix;
  return new Request(url, request);
}

export function mapCommerceResponse(response, innerUrl) {
  const location = response.headers.get('location');
  if (!location) return response;
  let target;
  try { target = new URL(location, innerUrl); } catch { return response; }
  const origin = new URL(innerUrl).origin;
  if (target.origin !== origin) return response;
  if (target.pathname !== PREFIX && !target.pathname.startsWith(`${PREFIX}/`)) {
    target.pathname = `${PREFIX}${target.pathname}`;
  }
  const headers = new Headers(response.headers);
  headers.set('location', `${target.pathname}${target.search}${target.hash}`);
  return new Response(response.body, { status: response.status, statusText: response.statusText, headers });
}

export async function routeCommerce(worker, request, env, ctx) {
  const inner = mapCommerceRequest(request);
  if (!inner) return new Response('Not found', { status: 404 });
  const response = await worker.fetch(inner, env, ctx);
  const adapted = await rewriteCommerceAppJs(response, inner);
  return rewriteCommerceHtmlAssets(mapCommerceResponse(adapted, inner.url));
}
