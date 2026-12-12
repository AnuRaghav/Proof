// Track C owns this file.
import assert from "node:assert/strict";
import { test } from "node:test";
import whopWebhook from "../netlify/functions/whop-webhook.mts";
import { BAKERY_ID, buildSeed } from "../netlify/lib/seed.mts";
import { createCheckout, priceOrder, startWhopCheckout, verifyWebhook } from "../netlify/lib/whop.mts";

const seed = buildSeed();
const bakery = seed.businesses.find((b) => b.id === BAKERY_ID)!;
const draft = seed.requests.find((r) => r.id === "req-demo-breakfast")!.matches[0].draft!;

// Whop's own example (docs.whop.com, webhooks guide).
const secret = "ws_0123456789abcdef0123456789abcdef0123456789abcdef0123456789abcdef";
const vector = {
  id: "msg_bQPHmO2eBnHYtWWuxAN9K3Xd",
  timestamp: "1786381404",
  body: '{"id":"msg_bQPHmO2eBnHYtWWuxAN9K3Xd","type":"payment.succeeded","api_version":"v1"}',
  signature: "v1,046B11XXOpx7zrQSTM+XYW8FwYZ+NqHCuvMDAF5Wr/A=",
};
const headers = (signature = vector.signature, timestamp = vector.timestamp) =>
  new Headers({ "webhook-id": vector.id, "webhook-timestamp": timestamp, "webhook-signature": signature });
const at = Number(vector.timestamp) * 1000;

test("checkout links go to our order page, where the buyer adjusts the order", async () => {
  delete process.env.URL;
  assert.deepEqual(await createCheckout(draft, bakery), { url: "/#/o/d-demo-breakfast", sandbox: true });
});

test("accepts Whop's example signature", () => {
  assert.equal(verifyWebhook(vector.body, headers(), at, secret), true);
  assert.equal(verifyWebhook(vector.body, headers(`v1,bogus ${vector.signature}`), at, secret), true, "any listed signature may match");
});

test("refuses a forged, tampered, stale or unsigned webhook", () => {
  assert.equal(verifyWebhook(vector.body, headers("v1,AAAA"), at, secret), false);
  assert.equal(verifyWebhook(vector.body.replace("v1", "v2"), headers(), at, secret), false);
  assert.equal(verifyWebhook(vector.body, headers(), at + 6 * 60_000, secret), false);
  assert.equal(verifyWebhook(vector.body, new Headers(), at, secret), false);
  assert.equal(verifyWebhook(vector.body, headers(), at, undefined), false);
});

test("the webhook function answers 401 without a valid signature", async () => {
  process.env.WHOP_WEBHOOK_SECRET = secret;
  const res = await whopWebhook(new Request("https://proof.test/api/whop-webhook", { method: "POST", headers: headers("v1,AAAA"), body: vector.body }));
  assert.equal(res.status, 401);
  delete process.env.WHOP_WEBHOOK_SECRET;
});

test("orders are priced from the menu and must reach the minimum", () => {
  assert.equal(priceOrder(bakery, draft.items), 29100);
  assert.equal(priceOrder(bakery, [{ menuItemId: "rainbow-party-platter", quantity: 1 }, { menuItemId: "doughnut-box", quantity: 0 }]), 9500);
  assert.throws(() => priceOrder(bakery, [{ menuItemId: "coffee-traveler", quantity: 1 }]), /minimum order is \$60/);
  assert.throws(() => priceOrder(bakery, [{ menuItemId: "gone", quantity: 1 }]), /no longer on the menu/);
  assert.throws(() => priceOrder(bakery, []), /at least one item/);
});

test("a real checkout sends a one-time price with the order in metadata", async () => {
  process.env.WHOP_API_KEY = "test-key";
  const sent: { url: string; init: RequestInit }[] = [];
  const realFetch = globalThis.fetch;
  globalThis.fetch = (async (url: string, init: RequestInit) => {
    sent.push({ url, init });
    return Response.json({ id: "ch_1", purchase_url: "https://whop.com/checkout/ch_1" });
  }) as typeof fetch;
  try {
    const items = [{ menuItemId: "bagel-platter-12", quantity: 3 }];
    const url = await startWhopCheckout({ ...bakery, whopCompanyId: "biz_demo" }, 19500, { draftId: "d-demo-breakfast", items, fulfilment: "delivery" });
    assert.equal(url, "https://whop.com/checkout/ch_1");
    assert.equal(sent[0].url, "https://api.whop.com/api/v1/checkout_configurations");
    assert.equal((sent[0].init.headers as Record<string, string>).Authorization, "Bearer test-key");
    const body = JSON.parse(sent[0].init.body as string);
    assert.equal(body.account_id, "biz_demo");
    assert.equal(body.variant.initial_price, 195);
    assert.equal(body.variant.billing_type, "one_time");
    assert.deepEqual(JSON.parse(body.metadata.items), items);
    await assert.rejects(startWhopCheckout(bakery, 19500, { draftId: "x", items, fulfilment: "pickup" }), /hasn't connected Whop/);
  } finally {
    globalThis.fetch = realFetch;
    delete process.env.WHOP_API_KEY;
  }
});
