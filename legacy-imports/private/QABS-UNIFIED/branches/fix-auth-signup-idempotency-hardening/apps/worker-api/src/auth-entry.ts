// Isolated Staging auth entrypoint. Deployment remains restricted to the auth-only allowlist.
import worker from "./index.ts";

const AUTH_PATHS = new Set([
  "/api/v1/auth/signup",
  "/api/v1/auth/login",
  "/api/v1/auth/me",
  "/api/v1/auth/logout",
  "/api/v1/auth/verify-email",
  "/api/v1/auth/verification/resend",
  "/api/v1/auth/password/forgot",
  "/api/v1/auth/password/reset",
  "/api/v1/requests",
  "/healthz",
  "/api/v1/health",
]);

export default {
  async fetch(request: Request, env: unknown, ctx: ExecutionContext): Promise<Response> {
    const { pathname } = new URL(request.url);
    if (!AUTH_PATHS.has(pathname)) {
      return new Response(JSON.stringify({ error: "NOT_FOUND" }), {
        status: 404,
        headers: { "content-type": "application/json; charset=utf-8" },
      });
    }
    return worker.fetch(request, env as never, ctx);
  },
};
