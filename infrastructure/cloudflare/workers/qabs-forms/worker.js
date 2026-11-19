const ALLOWED = new Set([
  "https://qabs1.store",
  "https://www.qabs1.store",
  "https://5my584-2x.myshopify.com",
]);
const clean = (v, fallback = "") => typeof v === "string" ? v.trim() : fallback;
const json = (body, status, origin) => new Response(JSON.stringify(body), {
  status,
  headers: {
    "Content-Type": "application/json; charset=utf-8",
    "Cache-Control": "no-store",
    "X-Content-Type-Options": "nosniff",
    ...(ALLOWED.has(origin) ? {
      "Access-Control-Allow-Origin": origin,
      "Access-Control-Allow-Methods": "POST, OPTIONS",
      "Access-Control-Allow-Headers": "Content-Type, Idempotency-Key",
      "Access-Control-Max-Age": "600",
    } : {}),
    "Vary": "Origin",
  },
});
async function hash(text) {
  return [...new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(text)))]
    .map(x => x.toString(16).padStart(2, "0")).join("");
}
async function notify(env, id) {
  const row = await env.DB.prepare(
    "SELECT r.*, o.status, o.resend_id, o.attempts FROM requests r JOIN notification_outbox o ON o.request_id=r.id WHERE r.id=?"
  ).bind(id).first();
  if (!row || row.status === "delivered") return row?.status || "pending";
  const mailKey = env.RESEND_API_KEY || env.QABS_RESEND_MIGRATION_KEY;
  if (!mailKey) return "not_configured";
  if (row.resend_id) {
    try {
      const res = await fetch("https://api.resend.com/emails/" + encodeURIComponent(row.resend_id), {
        headers: { Authorization: "Bearer " + mailKey },
        signal: AbortSignal.timeout(10000),
      });
      if (res.ok) {
        const mail = await res.json();
        const event = mail.last_event;
        if (["delivered", "bounced", "failed", "delivery_delayed"].includes(event)) {
          await env.DB.prepare("UPDATE notification_outbox SET status=?,updated_at=? WHERE request_id=?")
            .bind(event, new Date().toISOString(), id).run();
          return event;
        }
      }
    } catch {}
    await env.DB.prepare("UPDATE notification_outbox SET updated_at=? WHERE request_id=?")
      .bind(new Date().toISOString(), id).run();
    return row.status;
  }
  // Resend retains idempotency keys for 24h. Never auto-retry beyond that.
  if (Date.now() - Date.parse(row.created_at) > 23 * 3600000) return "manual_review_required";
  try {
    const res = await fetch("https://api.resend.com/emails", {
      method: "POST",
      headers: {
        Authorization: "Bearer " + mailKey,
        "Content-Type": "application/json",
        "Idempotency-Key": "qabs-notification/" + id,
      },
      signal: AbortSignal.timeout(10000),
      body: JSON.stringify({
        from: "QABS Forms <n@qabs1.store>",
        to: ["n@qabs1.store"],
        reply_to: row.email,
        subject: "QABS request " + id,
        text: [
          "Request: " + id, "Name: " + row.name, "Email: " + row.email,
          "Phone: " + (row.phone || ""), "Service: " + row.type,
          "Created: " + row.created_at, "", row.message,
        ].join("\n"),
      }),
    });
    let result = {};
    try { result = await res.json(); } catch {}
    const accepted = res.ok && typeof result.id === "string";
    const status = accepted ? "accepted_by_resend" : "send_failed";
    await env.DB.prepare(
      "UPDATE notification_outbox SET status=?,resend_id=?,attempts=attempts+1,error_code=?,updated_at=? WHERE request_id=?"
    ).bind(status, accepted ? result.id : null, accepted ? null : "http_" + res.status, new Date().toISOString(), id).run();
    return status;
  } catch {
    await env.DB.prepare(
      "UPDATE notification_outbox SET status='send_failed',attempts=attempts+1,error_code='network_error',updated_at=? WHERE request_id=?"
    ).bind(new Date().toISOString(), id).run();
    return "send_failed";
  }
}
export default {
  async fetch(request, env) {
    const path = new URL(request.url).pathname;
    const origin = request.headers.get("Origin") || "";
    if (path === "/health" && request.method === "GET") {
      try {
        await env.DB.prepare("SELECT 1").first();
        return json({
          ok: true, database: "connected",
          mailConfigured: Boolean(env.RESEND_API_KEY),
          spamProtectionConfigured: Boolean(env.TURNSTILE_SECRET_KEY),
          version: "qabs-forms-v2",
        }, 200, origin);
      } catch { return json({ok: false, database: "error"}, 503, origin); }
    }
    if (path !== "/api/requests") return json({error: "not_found"}, 404, origin);
    if (!ALLOWED.has(origin)) return json({error: "origin_not_allowed"}, 403, "");
    if (request.method === "OPTIONS") return json(null, 200, origin);
    if (request.method !== "POST") return json({error: "method_not_allowed"}, 405, origin);
    if (!/^application\/json(?:;|$)/i.test(request.headers.get("Content-Type") || ""))
      return json({error: "json_required"}, 415, origin);
    if (Number(request.headers.get("Content-Length")) > 24000)
      return json({error: "payload_too_large"}, 413, origin);
    let data;
    try {
      const reader = request.body?.getReader();
      if (!reader) return json({error: "invalid_json"}, 400, origin);
      const chunks = []; let size = 0;
      while (true) {
        const next = await reader.read();
        if (next.done) break;
        size += next.value.byteLength;
        if (size > 24000) { await reader.cancel(); return json({error: "payload_too_large"}, 413, origin); }
        chunks.push(next.value);
      }
      const joined = new Uint8Array(size); let offset = 0;
      for (const chunk of chunks) { joined.set(chunk, offset); offset += chunk.byteLength; }
      data = JSON.parse(new TextDecoder().decode(joined));
    } catch { return json({error: "invalid_json"}, 400, origin); }
    if (!data || typeof data !== "object" || Array.isArray(data))
      return json({error: "invalid_request"}, 400, origin);
    if (clean(data.website)) return json({error: "invalid_request"}, 400, origin);
    const name = clean(data.name), email = clean(data.email).toLowerCase();
    const phone = clean(data.phone), type = clean(data.type, "general");
    const message = clean(data.message);
    if (name.length < 2 || name.length > 120 ||
        !/^[^\s@<>]+@[^\s@<>]+\.[^\s@<>]+$/.test(email) || email.length > 254 ||
        phone.length > 40 || type.length > 80 || !type ||
        message.length < 3 || message.length > 5000 || data.consent !== true)
      return json({error: "validation_failed"}, 400, origin);
    const key = clean(request.headers.get("Idempotency-Key"));
    if (!/^[A-Za-z0-9_-]{16,80}$/.test(key)) return json({error: "idempotency_key_required"}, 400, origin);
    const ip = request.headers.get("CF-Connecting-IP");
    if (!ip) return json({error: "request_unavailable"}, 503, origin);
    const now = new Date().toISOString();
    const digest = await hash(JSON.stringify({name, email, phone, type, message}));
    try {
      const existing = await env.DB.prepare(
        "SELECT request_id,payload_hash,status FROM notification_outbox WHERE idempotency_key=?"
      ).bind(key).first();
      if (existing) {
        if (existing.payload_hash !== digest) return json({error: "idempotency_conflict"}, 409, origin);
        return json({ok: true, requestId: existing.request_id, emailStatus: existing.status, duplicate: true}, 200, origin);
      }
      if (!env.TURNSTILE_SECRET_KEY) return json({error: "protection_not_configured"}, 503, origin);
      const token = clean(data.turnstileToken);
      if (!token || token.length > 4096) return json({error: "verification_required"}, 400, origin);
      const verify = await fetch("https://challenges.cloudflare.com/turnstile/v0/siteverify", {
        method: "POST",
        headers: {"Content-Type": "application/json"},
        body: JSON.stringify({secret: env.TURNSTILE_SECRET_KEY, response: token, remoteip: ip}),
        signal: AbortSignal.timeout(10000),
      });
      const check = await verify.json();
      if (!check.success || !["qabs1.store", "www.qabs1.store", "5my584-2x.myshopify.com"].includes(check.hostname))
        return json({error: "verification_failed"}, 400, origin);
      const bucket = now.slice(0, 13) + ":" + await hash("qabs-rate-v2:" + ip);
      const rate = await env.DB.prepare(
        "INSERT INTO rate_limits (bucket,hits,updated_at) VALUES (?,1,?) ON CONFLICT(bucket) DO UPDATE SET hits=hits+1,updated_at=excluded.updated_at RETURNING hits"
      ).bind(bucket, now).first();
      if (rate.hits > 5) return json({error: "rate_limited"}, 429, origin);
      const id = "QABS-" + crypto.randomUUID().replaceAll("-", "").slice(0, 16).toUpperCase();
      await env.DB.batch([
        env.DB.prepare("INSERT INTO requests (id,name,email,phone,type,message,created_at) VALUES (?,?,?,?,?,?,?)")
          .bind(id, name, email, phone, type, message, now),
        env.DB.prepare("INSERT INTO notification_outbox (request_id,idempotency_key,payload_hash,status,attempts,created_at,updated_at) VALUES (?,?,?,'pending',0,?,?)")
          .bind(id, key, digest, now, now),
      ]);
      // Saving succeeds independently of email. Never tell the user to resend because mail failed.
      let emailStatus = "pending";
      try { emailStatus = await notify(env, id); } catch {}
      return json({ok: true, requestId: id, emailStatus}, 201, origin);
    } catch { return json({error: "storage_or_verification_unavailable"}, 503, origin); }
  },
  async scheduled(event, env, ctx) {
    ctx.waitUntil((async () => {
      const rows = await env.DB.prepare(
        "SELECT request_id FROM notification_outbox WHERE (status IN ('pending','send_failed') AND attempts<5 AND created_at>?) OR (status IN ('accepted_by_resend','delivery_delayed') AND updated_at>?) ORDER BY CASE WHEN status IN ('pending','send_failed') THEN 0 ELSE 1 END,updated_at LIMIT 10"
      ).bind(new Date(Date.now()-23*3600000).toISOString(), new Date(Date.now()-7*86400000).toISOString()).all();
      for (const row of rows.results) {
        try { await notify(env, row.request_id); } catch {}
      }
      await env.DB.prepare("DELETE FROM rate_limits WHERE updated_at<?")
        .bind(new Date(Date.now()-2*86400000).toISOString()).run();
    })());
  },
};