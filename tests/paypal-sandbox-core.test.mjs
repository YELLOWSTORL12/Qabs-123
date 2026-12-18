import test from "node:test";
import assert from "node:assert/strict";
import {
  createPayPalOrder,
  capturePayPalOrder,
  verifyPayPalWebhook,
  paypalSandboxReadiness,
} from "../integrations/paypal/paypal-core.mjs";

const env = {
  PAYPAL_MODE: "sandbox",
  PAYPAL_CLIENT_ID: "sandbox-client",
  PAYPAL_CLIENT_SECRET: "sandbox-secret",
  PAYPAL_WEBHOOK_ID: "sandbox-webhook",
};

test("readiness reports Sandbox configuration without exposing credentials", () => {
  assert.deepEqual(paypalSandboxReadiness(env), {
    provider: "paypal", mode: "sandbox", configured: true,
  });
  assert.equal(JSON.stringify(paypalSandboxReadiness(env)).includes("sandbox-secret"), false);
});

test("production mode is rejected before network access", async () => {
  await assert.rejects(
    createPayPalOrder({ ...env, PAYPAL_MODE: "production" },
      { id: "q-1", currency: "USD", amount: "12.00" }, "idem-1"),
    /Sandbox-only/,
  );
});

test("order creation uses server quote and PayPal idempotency header", async () => {
  const originalFetch = globalThis.fetch;
  const calls = [];
  globalThis.fetch = async (url, init) => {
    calls.push({ url, init });
    if (String(url).endsWith("/v1/oauth2/token")) {
      return new Response(JSON.stringify({ access_token: "test-token" }), { status: 200 });
    }
    return new Response(JSON.stringify({ id: "ORDER-1", status: "CREATED" }), { status: 201 });
  };
  try {
    const order = await createPayPalOrder(
      env, { id: "invoice-7", currency: "USD", amount: "24.50" }, "qabs-invoice-7",
    );
    assert.equal(order.id, "ORDER-1");
    const apiCall = calls[1];
    assert.equal(apiCall.init.headers["paypal-request-id"], "qabs-invoice-7");
    const payload = JSON.parse(apiCall.init.body);
    assert.equal(payload.purchase_units[0].reference_id, "invoice-7");
    assert.equal(payload.purchase_units[0].amount.value, "24.50");
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test("capture reports COMPLETED only when provider confirms it", async () => {
  const originalFetch = globalThis.fetch;
  globalThis.fetch = async (url) => String(url).endsWith("/v1/oauth2/token")
    ? new Response(JSON.stringify({ access_token: "test-token" }), { status: 200 })
    : new Response(JSON.stringify({
        id: "ORDER-2", status: "COMPLETED", purchase_units: [],
      }), { status: 201 });
  try {
    const result = await capturePayPalOrder(env, "ORDER-2", "capture-2");
    assert.equal(result.completed, true);
    assert.equal(result.status, "COMPLETED");
  } finally {
    globalThis.fetch = originalFetch;
  }
});

test("webhook verification requires provider SUCCESS", async () => {
  const originalFetch = globalThis.fetch;
  globalThis.fetch = async (url) => String(url).endsWith("/v1/oauth2/token")
    ? new Response(JSON.stringify({ access_token: "test-token" }), { status: 200 })
    : new Response(JSON.stringify({ verification_status: "SUCCESS" }), { status: 200 });
  try {
    const request = new Request("https://staging.qabs1.store/studio/api/paypal/webhook", {
      method: "POST",
      headers: {
        "paypal-transmission-id": "t-1",
        "paypal-transmission-time": "2026-11-27T00:00:00Z",
        "paypal-cert-url": "https://api.paypal.com/cert",
        "paypal-auth-algo": "SHA256withRSA",
        "paypal-transmission-sig": "signature",
      },
    });
    assert.equal(await verifyPayPalWebhook(env, request, { id: "event-1" }), true);
  } finally {
    globalThis.fetch = originalFetch;
  }
});
