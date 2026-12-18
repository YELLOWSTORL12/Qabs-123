/**
 * QABS PayPal Sandbox adapter.
 *
 * Server-side only. This module deliberately does not expose a browser-side
 * capture path and does not decide whether an invoice is paid. The caller must
 * authenticate the customer, load a server-owned quote, enforce tenant access,
 * persist idempotency state, and mark an invoice paid only after a verified
 * COMPLETED capture / webhook.
 *
 * Required Worker secrets:
 *   PAYPAL_CLIENT_ID
 *   PAYPAL_CLIENT_SECRET
 *   PAYPAL_WEBHOOK_ID
 *
 * Optional vars:
 *   PAYPAL_ENV=sandbox (anything other than "live" stays sandbox)
 */
const SANDBOX_API = "https://api-m.sandbox.paypal.com";
const LIVE_API = "https://api-m.paypal.com";

function apiBase(env) {
  return env.PAYPAL_ENV === "live" ? LIVE_API : SANDBOX_API;
}

function required(value, name) {
  if (!value || typeof value !== "string") {
    throw new Error(`Missing required PayPal configuration: ${name}`);
  }
  return value;
}

function money(value) {
  const n = Number(value);
  if (!Number.isFinite(n) || n <= 0 || !/^\d+(\.\d{1,2})?$/.test(String(value))) {
    throw new Error("Invalid server quote amount");
  }
  return n.toFixed(2);
}

async function paypalFetch(env, path, options = {}) {
  const clientId = required(env.PAYPAL_CLIENT_ID, "PAYPAL_CLIENT_ID");
  const secret = required(env.PAYPAL_CLIENT_SECRET, "PAYPAL_CLIENT_SECRET");
  const tokenRes = await fetch(`${apiBase(env)}/v1/oauth2/token`, {
    method: "POST",
    headers: {
      Authorization: `Basic ${btoa(`${clientId}:${secret}`)}`,
      "Content-Type": "application/x-www-form-urlencoded",
    },
    body: "grant_type=client_credentials",
  });
  const tokenData = await tokenRes.json();
  if (!tokenRes.ok || !tokenData.access_token) {
    throw new Error("PayPal OAuth token request failed");
  }

  const response = await fetch(`${apiBase(env)}${path}`, {
    ...options,
    headers: {
      Authorization: `Bearer ${tokenData.access_token}`,
      "Content-Type": "application/json",
      ...(options.headers || {}),
    },
  });
  const data = await response.json().catch(() => ({}));
  if (!response.ok) {
    // Do not leak credentials or full provider payloads to browser responses.
    const error = new Error(`PayPal API request failed (${response.status})`);
    error.status = response.status;
    error.providerIssue = data?.name || "PAYPAL_API_ERROR";
    throw error;
  }
  return data;
}

/**
 * Create an order from a trusted server-side quote only.
 * quote must be loaded from QABS persistence after authorization; never pass
 * an amount supplied by the browser.
 */
export async function createPayPalOrder(env, { quote, invoiceId, idempotencyKey }) {
  if (!quote || !invoiceId || !idempotencyKey) {
    throw new Error("A trusted quote, invoiceId and idempotencyKey are required");
  }
  if (!/^[A-Za-z0-9._:-]{1,128}$/.test(String(invoiceId))) {
    throw new Error("Invalid invoice identifier");
  }
  const currency = String(quote.currency || "USD").toUpperCase();
  if (!/^[A-Z]{3}$/.test(currency)) throw new Error("Invalid quote currency");

  const amount = money(quote.amount);
  const payload = {
    intent: "CAPTURE",
    purchase_units: [{
      reference_id: String(invoiceId),
      custom_id: String(invoiceId),
      amount: { currency_code: currency, value: amount },
    }],
    payment_source: {
      paypal: {
        experience_context: {
          shipping_preference: "NO_SHIPPING",
          user_action: "PAY_NOW",
        },
      },
    },
  };

  return paypalFetch(env, "/v2/checkout/orders", {
    method: "POST",
    headers: { "PayPal-Request-Id": String(idempotencyKey).slice(0, 108) },
    body: JSON.stringify(payload),
  });
}

/** Capture an existing order only after server-side invoice/order ownership checks. */
export async function capturePayPalOrder(env, { orderId, idempotencyKey }) {
  if (!orderId || !/^[A-Za-z0-9-]{5,80}$/.test(String(orderId))) {
    throw new Error("Invalid PayPal order id");
  }
  if (!idempotencyKey) throw new Error("An idempotency key is required");
  return paypalFetch(env, `/v2/checkout/orders/${encodeURIComponent(orderId)}/capture`, {
    method: "POST",
    headers: { "PayPal-Request-Id": String(idempotencyKey).slice(0, 108) },
    body: "{}",
  });
}

/**
 * Verify a webhook using PayPal's verification API.
 * Pass the exact parsed transmission headers and original event JSON.
 * Never process an event when verification_status is not SUCCESS.
 */
export async function verifyPayPalWebhook(env, request, event) {
  const webhookId = required(env.PAYPAL_WEBHOOK_ID, "PAYPAL_WEBHOOK_ID");
  const header = (name) => request.headers.get(name);
  const transmission = {
    auth_algo: header("paypal-auth-algo"),
    cert_url: header("paypal-cert-url"),
    transmission_id: header("paypal-transmission-id"),
    transmission_sig: header("paypal-transmission-sig"),
    transmission_time: header("paypal-transmission-time"),
    webhook_id: webhookId,
    webhook_event: event,
  };
  if (Object.values(transmission).some((v) => !v)) {
    throw new Error("Missing PayPal webhook verification headers");
  }
  const result = await paypalFetch(env, "/v1/notifications/verify-webhook-signature", {
    method: "POST",
    body: JSON.stringify(transmission),
  });
  return result.verification_status === "SUCCESS";
}

/** A capture is payable only when PayPal reports COMPLETED and amount/currency match. */
export function isCompletedCapture(capture, expected) {
  if (!capture || capture.status !== "COMPLETED" || !expected) return false;
  const actual = capture.amount || {};
  try {
    return actual.currency_code === String(expected.currency).toUpperCase()
      && money(actual.value) === money(expected.amount);
  } catch {
    return false;
  }
}

export function paypalMode(env) {
  return env.PAYPAL_ENV === "live" ? "live" : "sandbox";
}
