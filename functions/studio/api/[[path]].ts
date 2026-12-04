const ALLOWED_PREVIEW_HOSTS = new Set([
  "fix-preview-pages-auth-proxy-20261204.qabs-portal-preview.pages.dev",
  "6c34e279.qabs-portal-preview.pages.dev",
]);

const UPSTREAM_ORIGIN = "https://preview.qabs1.store";
const ALLOWED_METHODS = new Set(["GET", "POST", "PATCH", "OPTIONS"]);

export const onRequest: PagesFunction<{ STUDIO_API: Fetcher }> = async ({ request, env }) => {
  const incoming = new URL(request.url);

  // This function is intentionally limited to the isolated branch deployment.
  // Never attach this proxy to portal.qabs1.store or the production Pages environment.
  if (!ALLOWED_PREVIEW_HOSTS.has(incoming.hostname)) {
    return new Response("Not found", { status: 404 });
  }

  if (!incoming.pathname.startsWith("/studio/api/") && incoming.pathname !== "/studio/api") {
    return new Response("Not found", { status: 404 });
  }

  if (!ALLOWED_METHODS.has(request.method)) {
    return new Response("Method not allowed", {
      status: 405,
      headers: { Allow: "GET, POST, PATCH, OPTIONS" },
    });
  }

  // Validate the browser's original Origin before adapting it for the existing
  // preview Worker, whose APP_ORIGIN is pinned to preview.qabs1.store.
  // The Worker still validates its own Origin and session-bound CSRF token.
  if (request.method !== "GET" && request.method !== "OPTIONS") {
    const origin = request.headers.get("Origin");
    if (!origin || origin !== incoming.origin) {
      return Response.json({ error: "origin_not_allowed" }, { status: 403 });
    }
  }

  if (!env.STUDIO_API) {
    return Response.json({ error: "preview_api_binding_unavailable" }, { status: 503 });
  }

  const upstreamUrl = new URL(incoming.pathname + incoming.search, UPSTREAM_ORIGIN);
  const headers = new Headers(request.headers);
  headers.set("Origin", UPSTREAM_ORIGIN);
  headers.delete("Host");

  const upstreamRequest = new Request(upstreamUrl, {
    method: request.method,
    headers,
    body: request.method === "GET" || request.method === "HEAD" ? undefined : request.body,
    redirect: "manual",
  });

  return env.STUDIO_API.fetch(upstreamRequest);
};
