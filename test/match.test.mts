// Track B owns this file. Example test against the sandbox matcher; replace with the real rules.
import assert from "node:assert/strict";
import { test } from "node:test";
import { draftReply } from "../netlify/lib/draft.mts";
import { matchRequest } from "../netlify/lib/match.mts";
import { BAKERY_ID, SUSHI_ID, buildSeed } from "../netlify/lib/seed.mts";

const seed = buildSeed();
const request = (id: string) => seed.requests.find((r) => r.id === id)!;

test("the breakfast story matches the bakery, not the sushi shop", () => {
  const matches = matchRequest(request("req-demo-breakfast"), seed.businesses);
  assert.deepEqual(matches.map((m) => m.businessId), [BAKERY_ID]);
  assert.ok(matches[0].reasons.includes("2.6 mi away"));
});

test("the sushi post goes to the sushi shop only", () => {
  assert.deepEqual(matchRequest(request("req-demo-sushi"), seed.businesses).map((m) => m.businessId), [SUSHI_ID]);
});

test("the gluten-free shiva request carries a warning", () => {
  const [match] = matchRequest(request("req-demo-cake"), seed.businesses);
  assert.deepEqual(match.warnings, ["no gluten-free bagels on the menu"]);
});

test("a draft's total is worked out from the menu", () => {
  const bakery = seed.businesses.find((b) => b.id === BAKERY_ID)!;
  const draft = draftReply(request("req-demo-breakfast"), bakery);
  const prices = new Map(bakery.menu.map((m) => [m.id, m.priceCents]));
  assert.equal(draft.totalCents, draft.items.reduce((sum, i) => sum + prices.get(i.menuItemId)! * i.quantity, 0));
  assert.equal(draft.status, "drafted");
});
