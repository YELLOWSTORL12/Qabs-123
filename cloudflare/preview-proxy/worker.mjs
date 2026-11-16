const DEMO_ORIGIN = "https://qabs-123-demo.pages.dev";
const PARTNERSHIPS_ORIGIN = "https://qabs-partnerships-preview-20261113.qabs1store.workers.dev";

export default {
  async fetch(request, env) {
    const url = new URL(request.url);

    if (url.pathname === "/partnerships" || url.pathname.startsWith("/partnerships/")) {
      const target = new URL(
        url.pathname === "/partnerships" ? "/" : url.pathname,
        PARTNERSHIPS_ORIGIN
      );
      target.search = url.search;
      return Response.redirect(target.toString(), 302);
    }

    // Keep the existing isolated-staging API service binding intact.
    if (
      url.pathname.startsWith("/api/") ||
      url.pathname === "/health" ||
      url.pathname === "/diagnostic"
    ) {
      return env.API.fetch(request);
    }

    if (request.method !== "GET" && request.method !== "HEAD") {
      return new Response("Method not allowed", {
        status: 405,
        headers: {
          allow: "GET, HEAD",
          "x-content-type-options": "nosniff"
        }
      });
    }

    // Serve the complete Demo experience through the main Preview hostname.
    const target = new URL(url.pathname + url.search, DEMO_ORIGIN);
    const upstreamRequest = new Request(target.toString(), request);
    const upstream = await fetch(upstreamRequest);

    const headers = new Headers(upstream.headers);
    headers.set("x-qabs-preview-source", "demo.qabs1.store");
    headers.set("x-content-type-options", "nosniff");
    headers.set("referrer-policy", "strict-origin-when-cross-origin");
    headers.set("cache-control", "no-store");

    return new Response(upstream.body, {
      status: upstream.status,
      statusText: upstream.statusText,
      headers
    });
  }
};
