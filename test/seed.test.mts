// Phase 0. The sandbox data must add up to the figures in design/brief-catering-requests.md.
import assert from "node:assert/strict";
import { test } from "node:test";
import { BAKERY_ID, buildSeed, nyTime } from "../netlify/lib/seed.mts";
import { BusinessSchema, CateringRequestSchema, OrderSchema, OutcomeSchema } from "../netlify/lib/store.mts";

const at = new Date("2026-12-13T13:00:00Z"); // Sunday 8am in New York, demo time
const seed = buildSeed(at);
const mine = seed.requests.flatMap((r) => r.matches.filter((m) => m.businessId === BAKERY_ID));

test("every record fits its schema and is marked sandbox", () => {
  for (const b of seed.businesses) assert.equal(BusinessSchema.parse(b).sandbox, true);
  for (const r of seed.requests) assert.equal(CateringRequestSchema.parse(r).sandbox, true);
  for (const o of seed.orders) assert.equal(OrderSchema.parse(o).sandbox, true);
  for (const o of seed.outcomes) assert.equal(OutcomeSchema.parse(o).sandbox, true);
});

test("the month adds up: 41 found, 11 matched, 6 replies sent, 3 orders, $512", () => {
  assert.equal(seed.requests.length, 41);
  assert.equal(mine.length, 11);
  assert.equal(mine.filter((m) => m.draft?.status === "sent").length, 6);
  assert.equal(seed.orders.length, 3);
  assert.equal(seed.orders.reduce((sum, o) => sum + o.totalCents, 0), 51200);
});

test("all requests were found within the last 30 days", () => {
  for (const r of seed.requests) assert.ok(at.getTime() - Date.parse(r.foundAt) < 30 * 86_400_000, r.id);
});

test("demo times are relative to seeding: the story is 22 minutes old, the breakfast is next Friday", () => {
  const story = seed.requests.find((r) => r.id === "req-demo-breakfast")!;
  assert.equal(at.getTime() - Date.parse(story.postedAt), 22 * 60_000);
  assert.equal(story.wants.eventAt, "2026-12-18T08:00:00-05:00");
  assert.equal(nyTime("2026-07-03", "08:00"), "2026-07-03T08:00:00-04:00");
});

test("every draft total matches its menu prices", () => {
  const prices = new Map(seed.businesses.flatMap((b) => b.menu.map((m) => [m.id, m.priceCents] as const)));
  for (const r of seed.requests)
    for (const m of r.matches)
      if (m.draft) assert.equal(m.draft.totalCents, m.draft.items.reduce((s, i) => s + prices.get(i.menuItemId)! * i.quantity, 0), m.draft.id);
});
