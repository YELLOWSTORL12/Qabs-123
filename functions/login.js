// Serve the preview SPA, not the API-only authentication worker.
export async function onRequest({ request, next }) {
  if (request.method !== 'GET' && request.method !== 'HEAD') {
    return new Response(null, { status: 405, headers: { Allow: 'GET, HEAD' } });
  }
  return next();
}
