import assert from "node:assert/strict";
import { test } from "node:test";
import { answerFor, confirmationFor, holdReason } from "../netlify/lib/autopilot.mts";
import type { Business, Order } from "../netlify/lib/model.mts";
import { BAKERY_ID, buildSeed } from "../netlify/lib/seed.mts";

const at = new Date("2026-12-13T13:00:00Z");
const seed = buildSeed(at);
const bakery: Business = { ...seed.businesses.find((b) => b.id === BAKERY_ID)!, autopilot: { on: true, maxOrderCents: 30_000, approveReplies: true, confirmOrders: true, answerQuestions: true } };
const req = (id: string) => seed.requests.find((r) => r.id === id)!;
const matchOf = (id: string) => req(id).matches.find((m) => m.businessId === BAKERY_ID)! as Parameters<typeof holdReason>[2];

test("approves the Elmsford breakfast: on the menu, under the limit, enough notice", () => {
  assert.equal(holdReason(bakery, req("req-demo-breakfast"), matchOf("req-demo-breakfast"), at.getTime()), null);
});

test("holds the shiva (gluten-free warning) and anything over the limit", () => {
  assert.match(holdReason(bakery, req("req-demo-cake"), matchOf("req-demo-cake"), at.getTime())!, /gluten-free/);
  const low = { ...bakery, autopilot: { ...bakery.autopilot!, maxOrderCents: 10_000 } };
  assert.match(holdReason(low, req("req-demo-breakfast"), matchOf("req-demo-breakfast"), at.getTime())!, /over your \$100 limit/);
});

test("holds a request too close to its event", () => {
  const late = at.getTime() + 6.9 * 86_400_000; // breakfast is about 5 days out; 7 days later it's past
  assert.match(holdReason(bakery, req("req-demo-breakfast"), matchOf("req-demo-breakfast"), late)!, /notice/);
});

const order: Order = {
  id: "ord-test", requestId: "req-demo-breakfast", businessId: BAKERY_ID, items: [{ menuItemId: "bagel-platter-12", quantity: 3 }],
  totalCents: 19500, eventAt: "2026-12-18T13:00:00.000Z", fulfilment: "pickup", whopPaymentId: "p", status: "paid", source: "social_story", sandbox: true,
};

test("answers routine questions from the order and hands the rest to the owner", () => {
  assert.match(answerFor(bakery, order, "What time is pickup?")!, /pickup at Sunshine Bagels in Ardsley/);
  assert.match(answerFor(bakery, order, "how many does it feed")!, /feeds about 36/);
  assert.match(answerFor(bakery, order, "how much do I still owe?")!, /\$195, paid in full/);
  assert.equal(answerFor(bakery, order, "Can we change it to Saturday?"), null);
  assert.equal(answerFor(bakery, order, "Do the bagels have sesame? Allergy"), null);
  assert.equal(answerFor(bakery, order, "Can you add balloons"), null);
});

test("the confirmation states only what's on the order", () => {
  assert.equal(confirmationFor(bakery, order), "Thanks for your order! We've got 3 × Bagel platter for 12 (a dozen bagels, 2 cream cheeses), ready for pickup in Ardsley on Fri, Dec 18, 8:00 AM. If anything changes, reply here. — Sunshine Bagels");
});
