// Track C owns this file. Example test against the sandbox checkout; add webhook and order tests.
import assert from "node:assert/strict";
import { test } from "node:test";
import { BAKERY_ID, buildSeed } from "../netlify/lib/seed.mts";
import { createCheckout, verifyWebhook } from "../netlify/lib/whop.mts";

test("without a Whop key, checkout links to the public order page", async () => {
  delete process.env.WHOP_API_KEY;
  delete process.env.URL;
  const seed = buildSeed();
  const bakery = seed.businesses.find((b) => b.id === BAKERY_ID)!;
  const draft = seed.requests.find((r) => r.id === "req-demo-breakfast")!.matches[0].draft!;
  assert.deepEqual(await createCheckout(draft, bakery), { url: "/#/o/d-demo-breakfast", sandbox: true });
});

test("an unverified webhook is refused", () => {
  assert.equal(verifyWebhook("{}", new Headers()), false);
});
