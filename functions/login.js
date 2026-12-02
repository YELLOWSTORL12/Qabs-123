import { forwardStudioRequest } from './_lib/studio-proxy.mjs';

export async function onRequest({ request, env }) {
  return forwardStudioRequest({ request, env, rewritePrefix: '/workspace' });
}
