import { forwardStudioRequest } from '../_lib/studio-proxy.mjs';

export async function onRequest({ request, env }) {
  return forwardStudioRequest({ request, env, rewriteFromPrefix: '/workspace', rewritePrefix: '/studio' });
}
