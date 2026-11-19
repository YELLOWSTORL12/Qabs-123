const FRONTEND_ORIGIN = "https://a4825d11.qabs-workspace-reference-preview.pages.dev";
const PARTNERSHIPS_ORIGIN = "https://qabs-partnerships-preview-20261113.qabs1store.workers.dev";
export default {
 async fetch(request, env) {
  const url = new URL(request.url);
  if (url.pathname === "/partnerships" || url.pathname.startsWith("/partnerships/")) {
   const target = new URL(url.pathname === "/partnerships" ? "/" : url.pathname, PARTNERSHIPS_ORIGIN);
   target.search = url.search;
   return Response.redirect(target.toString(), 302);
  }
  if (url.pathname.startsWith("/api/") || url.pathname === "/health" || url.pathname === "/diagnostic") {
   return env.API.fetch(request);
  }
  if (request.method !== "GET" && request.method !== "HEAD") {
   return new Response("Method not allowed", { status: 405, headers: { allow: "GET, HEAD", "x-content-type-options": "nosniff" } });
  }
  const target = new URL(url.pathname + url.search, FRONTEND_ORIGIN);
  const upstream = await fetch(new Request(target.toString(), request));
  const headers = new Headers(upstream.headers);
  headers.set("x-qabs-preview-source", "qabs-workspace-reference-preview");
  headers.set("x-content-type-options", "nosniff");
  headers.set("referrer-policy", "strict-origin-when-cross-origin");
  headers.set("cache-control", "no-store");
  return new Response(upstream.body, { status: upstream.status, statusText: upstream.statusText, headers });
 }
};