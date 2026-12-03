import { forwardStudioRequest } from '../_lib/studio-proxy.mjs';

export async function onRequest({ request, env, next }) {
  const path = new URL(request.url).pathname;
  // Only the workspace shell is served locally; API aliases keep their proxy.
  if (path === '/workspace' || path === '/workspace/') {
    if (request.method !== 'GET' && request.method !== 'HEAD') {
      return new Response(null, { status: 405, headers: { Allow: 'GET, HEAD' } });
    }
    return next();
  }
  return forwardStudioRequest({ request, env, rewriteFromPrefix: '/workspace', rewritePrefix: '/studio' });
}
