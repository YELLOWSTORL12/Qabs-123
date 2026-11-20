// Only static assets known to belong to the recovered Commerce UI are mapped.
// Navigational, CSS, script-generated and API URLs are deliberately untouched.
const PREFIX = '/recovered-commerce';

export function mapCommerceStaticAsset(value) {
  if (typeof value !== 'string' || !value.startsWith('/') || value.startsWith('//')) return value;
  // No encoded separators: avoid turning path data into a different path.
  if (/%(?:2f|5c)/i.test(value) || value.includes('\\')) return value;
  let url;
  try { url = new URL(value, 'https://invalid.example'); } catch { return value; }
  if (!(url.pathname === '/app.js' || url.pathname === '/app.css' || url.pathname.startsWith('/assets/'))) return value;
  return `${PREFIX}${url.pathname}${url.search}${url.hash}`;
}

export function rewriteCommerceHtmlAssets(response, Rewriter = globalThis.HTMLRewriter) {
  const contentType = response.headers.get('content-type') || '';
  if (!/^text\/html(?:\s*;|\s*$)/i.test(contentType)) return response;
  if (typeof Rewriter !== 'function') return new Response('HTML rewriting unavailable', { status: 503, headers: { 'cache-control': 'no-store' } });
  const handler = attribute => ({ element(element) {
    const value = element.getAttribute(attribute);
    const mapped = mapCommerceStaticAsset(value);
    if (mapped !== value) element.setAttribute(attribute, mapped);
  } });
  return new Rewriter()
    .on('link[href]', handler('href'))
    .on('script[src]', handler('src'))
    .on('img[src]', handler('src'))
    .transform(response);
}
