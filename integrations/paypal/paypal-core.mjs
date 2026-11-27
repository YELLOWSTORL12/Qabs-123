/**
 * QABS PayPal Checkout core (Sandbox-first).
 *
 * Deliberately not wired to public routes yet. The active staging Worker currently
 * has no D1/R2/service bindings, and route/session/tenant contracts must be verified
 * before exposing payment endpoints.
 *
 * Required Worker secrets:
 *   PAYPAL_CLIENT_ID
 *   PAYPAL_CLIENT_SECRET
 *   PAYPAL_WEBHOOK_ID
 *
 * Optional:
 *   PAYPAL_MODE = "sandbox" (anything else is rejected by this module)
 *
 * Route integration MUST:
 * - authenticate the QABS session and enforce CSRF on create/capture routes;
 * - resolve the payable quote from trusted server-side records (never browser amount);
 * - verify quote ownership/tenant and status before calling these functions;
 * - persist order/capture state with unique idempotency keys;
 * - mark an invoice paid only after COMPLETED capture is confirmed server-side;
 * - verify webhook signatures before processing and deduplicate event IDs.
 */

const API_BASE = "https://api-m.sandbox.paypal.com";

function required(value, name) {
  if (typeof value !== "string" || !value.trim()) {
    throw new Error(`Missing required PayPal configuration: ${name}`);
  }
  return value.trim();
}

function assertSandbox(env) {
  const mode = (env.PAYPAL_MODE || "sandbox").toLowerCase();
  if (mode !== "sandbox") {
    throw new Error("QABS staging PayPal integration is Sandbox-only.");
  }
}

async function accessToken(env) {
  assertSandbox(env);
  const clientId = required(env.PAYPAL_CLIENT_ID, "PAYPAL_CLIENT_ID");
  const secret = required(env.PAYPAL_CLIENT_SECRET, "PAYPAL_CLIENT_SECRET");
  const basic = btoa(`${clientId}:${secret}`);
  const response = await fetch(`${API_BASE}/v1/oauth2/token`, {
    method: "POST",
    headers: {
      authorization: `Basic ${basic}`,
      "content-type": "application/x-www-form-urlencoded",
    },
    body: "grant_type=client_credentials",
  });
  const data = await response.json().catch(() => ({}));
  if (!response.ok || !data.access_token) {
    throw new Error(`PayPal OAuth failed (HTTP ${response.status}).`);
  }
  return data.access_token;
}

async function paypalRequest(env, path, { method = "GET", body, requestId } = {}) {
  const token = await accessToken(env);
  const headers = {
    authorization: `Bearer ${token}`,
    accept: "application/json",
    "content-type": "application/json",
  };
  if (requestId) headers["paypal-request-id"] = requestId;
  const response = await fetch(`${API_BASE}${path}`, {
    method,
    headers,
    ...(body === undefined ? {} : { body: JSON.stringify(body) }),
  });
  const data = await response.json().catch(() => ({}));
  if (!response.ok) {
    // Do not return provider payloads to the browser; they may contain internal details.
    throw new Error(`PayPal API request failed (HTTP ${response.status}).`);
  }
  return data;
}

/**
 * quote must come from a trusted QABS server-side quote/invoice record.
 * quote: { id, currency, amount, description }
 */
export async function createPayPalOrder(env, quote, idempotencyKey) {
  assertSandbox(env);
  if (!quote || !quote.id || !/^[A-Z]{3}$/.test(quote.currency || "")) {
    throw new TypeError("A valid server-resolved quote is required.");
  }
  const amount = Number(quote.amount);
  if (!Number.isFinite(amount) || amount <= 0 || !/^\d{1,10}(\.\d{1,2})?$/.test(String(quote.amount))) {
    throw new TypeError("Quote amount must be a positive server-calculated decimal.");
  }
  const key = required(idempotencyKey, "idempotency key");
  return paypalRequest(env, "/v2/checkout/orders", {
    method: "POST",
    requestId: key,
    body: {
      intent: "CAPTURE",
      purchase_units: [{
        reference_id: String(quote.id),
        description: String(quote.description || "QABS service payment").slice(0, 127),
        amount: { currency_code: quote.currency, value: amount.toFixed(2) },
      }],
      payment_source: {
        paypal: {
          experience_context: {
            shipping_preference: "NO_SHIPPING",
            user_action: "PAY_NOW",
          },
        },
      },
    },
  });
}

export async function capturePayPalOrder(env, orderId, idempotencyKey) {
  assertSandbox(env);
  const id = required(orderId, "PayPal order ID");
  const key = required(idempotencyKey, "idempotency key");
  const result = await paypalRequest(
    env,
    `/v2/checkout/orders/${encodeURIComponent(id)}/capture`,
    { method: "POST", requestId: key, body: {} },
  );
  return {
    id: result.id,
    status: result.status,
    completed: result.status === "COMPLETED",
    // Callers must still reconcile the returned amount/currency/reference_id
    // against the original server-side quote before marking anything as paid.
    purchaseUnits: result.purchase_units || [],
  };
}

export async function verifyPayPalWebhook(env, request, event) {
  assertSandbox(env);
  const webhookId = required(env.PAYPAL_WEBHOOK_ID, "PAYPAL_WEBHOOK_ID");
  const headers = request.headers;
  const transmissionId = headers.get("paypal-transmission-id");
  const transmissionTime = headers.get("paypal-transmission-time");
  const certUrl = headers.get("paypal-cert-url");
  const authAlgo = headers.get("paypal-auth-algo");
  const transmissionSig = headers.get("paypal-transmission-sig");
  if (![transmissionId, transmissionTime, certUrl, authAlgo, transmissionSig].every(Boolean)) {
    return false;
  }
  const result = await paypalRequest(env, "/v1/notifications/verify-webhook-signature", {
    method: "POST",
    body: {
      auth_algo: authAlgo,
      cert_url: certUrl,
      transmission_id: transmissionId,
      transmission_sig: transmissionSig,
      transmission_time: transmissionTime,
      webhook_id: webhookId,
      webhook_event: event,
    },
  });
  return result.verification_status === "SUCCESS";
}

/** Minimal readiness response; never exposes credential presence or values. */
export function paypalSandboxReadiness(env) {
  const configured = Boolean(
    env.PAYPAL_CLIENT_ID &&
    env.PAYPAL_CLIENT_SECRET &&
    env.PAYPAL_WEBHOOK_ID,
  );
  return { provider: "paypal", mode: "sandbox", configured };
}
