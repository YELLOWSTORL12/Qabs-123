import { forwardStudioRequest } from '../../_lib/studio-proxy.mjs';

export async function onRequest(context) {
  return forwardStudioRequest({ ...context, rewriteFromPrefix: '/studio', rewritePrefix: '/workspace' });
}
