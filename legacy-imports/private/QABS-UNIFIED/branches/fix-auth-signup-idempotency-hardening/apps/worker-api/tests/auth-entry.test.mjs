import test from "node:test";
import assert from "node:assert/strict";
import authWorker from "../src/auth-entry.ts";

test("auth-only entrypoint forwards the versioned service-requests API", async () => {
  const response = await authWorker.fetch(
    new Request("https://preview.qabs1.store/api/v1/requests"),
    {},
    {}
  );
  assert.equal(response.status, 503);
  assert.deepEqual(await response.json(), { error: "REQUESTS_DATABASE_UNAVAILABLE" });
});

test("auth-only entrypoint exposes health checks", async () => {
  const response = await authWorker.fetch(
    new Request("https://preview.qabs1.store/healthz"),
    { APP_ENV: "staging" },
    {}
  );
  assert.equal(response.status, 200);
  assert.equal((await response.json()).service, "qabs-worker-api");
});
