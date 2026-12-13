// Track B owns this file. Matching rules and reply drafts.
import assert from "node:assert/strict";
import { test } from "node:test";
import { draftReply } from "../netlify/lib/draft.mts";
import { checkBusiness, hasExpired, matchRequest } from "../netlify/lib/match.mts";
import { planMatching } from "../netlify/lib/match-run.mts";
import type { CateringRequest } from "../netlify/lib/model.mts";
import { findPlace, milesBetween } from "../netlify/lib/places.mts";
import { BAKERY_ID, SUSHI_ID, buildSeed, nyTime } from "../netlify/lib/seed.mts";

const now = new Date("2026-12-12T15:00:00Z");
const seed = buildSeed(now);
const bakery = seed.businesses.find((b) => b.id === BAKERY_ID)!;
const sushi = seed.businesses.find((b) => b.id === SUSHI_ID)!;
const demo = (id: string) => seed.requests.find((r) => r.id === id)!;
type Over = Omit<Partial<CateringRequest>, "wants"> & { wants?: Partial<CateringRequest["wants"]> };
const request = (over: Over = {}): CateringRequest => ({
  id: "r1",
  source: "forum",
  url: "https://www.reddit.com/r/Westchester/comments/x/",
  postedAt: now.toISOString(),
  foundAt: now.toISOString(),
  text: "Need bagels for 25 at our Elmsford office",
  score: 0.8,
  status: "found",
  matches: [],
  sandbox: true,
  ...over,
  wants: { food: "bagels", headcount: 25, eventAt: nyTime("2026-12-18", "09:00"), place: "Elmsford", diets: [], ...over.wants },
});

// ---- The three demo requests ----

test("the breakfast story matches the bakery, not the sushi shop", () => {
  const matches = matchRequest(demo("req-demo-breakfast"), seed.businesses, now);
  assert.deepEqual(matches.map((m) => m.businessId), [BAKERY_ID]);
  assert.deepEqual(matches[0].reasons.slice(0, 2), ["makes breakfast catering", "3.2 mi away"]);
});

test("the sushi post goes to the sushi shop only", () => {
  const matches = matchRequest(demo("req-demo-sushi"), seed.businesses, now);
  assert.deepEqual(matches.map((m) => m.businessId), [SUSHI_ID]);
  assert.ok(matches[0].reasons.includes("in Hartsdale"), "the place comes from the post's words");
});

test("the gluten-free shiva request carries a warning", () => {
  const [match] = matchRequest(demo("req-demo-cake"), seed.businesses, now);
  assert.equal(match.businessId, BAKERY_ID);
  assert.deepEqual(match.warnings, ["no gluten-free bagels on the menu"]);
});

// ---- Hard checks ----

test("each hard check can fail a match, and says why", () => {
  const why = (r: CateringRequest) => {
    const c = checkBusiness(r, bakery, now);
    return c.ok ? "ok" : c.why;
  };
  assert.equal(why(request()), "ok");
  assert.equal(why(request({ wants: { food: "tacos" }, text: "tacos for 25" })), "doesn't make tacos");
  assert.match(why(request({ wants: { place: "Williamsburg" }, text: "bagels in Williamsburg" })), /Williamsburg is \d+\.\d mi away \(radius 5 mi\)/);
  assert.match(why(request({ wants: { eventAt: new Date(now.getTime() + 20 * 3_600_000).toISOString() } })), /needs 48 h notice, has 20 h/);
  assert.equal(why(request({ wants: { eventAt: nyTime("2026-12-25", "09:00") } })), "not taking catering on Dec 25");
  assert.equal(why(request({ wants: { eventAt: nyTime("2026-12-01", "09:00") } })), "the event has passed");
  assert.equal(why(request({ wants: { budgetCents: 4000 } })), "budget $40 is under the $60 minimum");
});

test("what can't be checked becomes a warning, not a failure", () => {
  const c = checkBusiness(request({ wants: { food: undefined, eventAt: undefined, place: undefined, headcount: undefined }, text: "Anyone know a good caterer?" }), bakery, now);
  assert.ok(c.ok);
  assert.deepEqual(c.match.warnings, ["they didn't say what food", "no date or town in the post", "no headcount in the post"]);
  assert.ok(c.match.score <= 0.6);
});

test("real NYC finds are out of range for the Westchester shops", () => {
  const nyc = request({ wants: { food: "breakfast", place: "Midtown" }, text: "breakfast for 30 at our Midtown office" });
  assert.deepEqual(matchRequest(nyc, seed.businesses, now), []);
});

test("places come from the words, and the distance is right", () => {
  assert.equal(findPlace("Hartsdale/Scarsdale area")?.name, "Hartsdale");
  assert.equal(findPlace("party in East Harlem")?.name, "East Harlem");
  assert.equal(findPlace("rye bread for 20"), undefined);
  assert.equal(findPlace("near Bronxville station")?.name, "Bronxville");
  assert.ok(Math.abs(milesBetween(findPlace("Ardsley")!.at, findPlace("Elmsford")!.at) - 3.1) < 0.2);
});

// ---- Drafts ----

test("a draft's items and total come from the menu, sized to the headcount", () => {
  const draft = draftReply(demo("req-demo-breakfast"), bakery, now);
  const menu = new Map(bakery.menu.map((m) => [m.id, m]));
  const total = draft.items.reduce((s, i) => s + menu.get(i.menuItemId)!.priceCents * i.quantity, 0);
  assert.equal(draft.totalCents, total);
  assert.equal(draft.status, "drafted");
  const feeds = draft.items.filter((i) => !/coffee/.test(i.menuItemId)).reduce((s, i) => s + menu.get(i.menuItemId)!.serves * i.quantity, 0);
  assert.ok(feeds >= 30, "feeds everyone");
  assert.ok(draft.items.some((i) => i.menuItemId === "coffee-traveler"), "breakfast comes with coffee");
  assert.match(draft.message, /^Hi! Sunshine Bagels in Ardsley here, close to Elmsford\. We can do breakfast for 30 on \w{3}, Dec \d+: /);
  assert.match(draft.message, /You can order and pay here:$/);
});

test("drafts meet the minimum order, prefer the diet, and say what's missing", () => {
  const small = draftReply(request({ wants: { headcount: 3 } }), bakery, now);
  assert.ok(small.totalCents >= bakery.minOrderCents);
  const vegan = draftReply(request({ wants: { food: "sushi", diets: ["vegan"], place: "Hartsdale", headcount: 10 }, text: "vegan sushi for 10 in Hartsdale" }), sushi, now);
  assert.deepEqual(vegan.items, [{ menuItemId: "veggie-roll-platter", quantity: 1 }]);
  const gf = draftReply(demo("req-demo-cake"), bakery, now);
  assert.match(gf.message, /^Hi, we're so sorry for your loss\./);
  assert.match(gf.message, /We don't have gluten-free options on our menu/);
  const noDate = draftReply(request({ wants: { eventAt: undefined, headcount: undefined } }), bakery, now);
  assert.match(noDate.message, /sized for about 12/);
  assert.match(noDate.message, /Tell us the date, or order and pay here:$/);
});

test("draft ids are stable and short", () => {
  const r = request();
  assert.equal(draftReply(r, bakery, now).id, draftReply(r, bakery, now).id);
  assert.match(draftReply(r, bakery, now).id!, /^d-[0-9a-f]{16}$/);
});

// ---- A matching pass ----

test("a pass matches found requests, alerts their owners, and never re-matches the seed", () => {
  const found = request({ id: "r-new" });
  const plan = planMatching([...seed.requests, found], seed.businesses, now);
  assert.deepEqual(plan.updates.filter((r) => r.status === "matched").map((r) => r.id), ["r-new"]);
  assert.ok(plan.updates.every((r) => r.id === "r-new" || r.status === "expired"), "seeded requests can only expire");
  assert.equal(plan.updates.find((r) => r.id === "r-new")!.matches[0].draft?.status, "drafted");
  assert.deepEqual(plan.alerts.map((a) => a.business.id), [BAKERY_ID]);
});

test("a request no business fits stays found; demo posts never go to real businesses", () => {
  assert.deepEqual(planMatching([request({ wants: { food: "tacos" }, text: "tacos for 25" })], seed.businesses, now).updates, []);
  const real = { ...bakery, id: "biz-real", sandbox: false };
  assert.deepEqual(planMatching([request()], [real], now).updates, [], "a demo post doesn't reach a real shop");
  const [matched] = planMatching([request({ sandbox: false })], seed.businesses, now).updates;
  assert.deepEqual(matched.matches.map((m) => m.businessId), [BAKERY_ID], "a real post reaches the demo bagel shop");
});

test("past events and day-old stories expire, unless the owner already replied", () => {
  const past = request({ status: "matched", wants: { eventAt: nyTime("2026-12-10", "09:00") } });
  assert.equal(hasExpired(past, now), true);
  const story = request({ source: "social_story", postedAt: new Date(now.getTime() - 25 * 3_600_000).toISOString() });
  assert.equal(hasExpired(story, now), true);
  const replied = { ...past, matches: [{ businessId: BAKERY_ID, score: 1, reasons: [], draft: { message: "", items: [], totalCents: 0, status: "sent" as const } }] };
  assert.equal(hasExpired(replied, now), false);
});

test("reasons name the food the way people say it", async () => {
  const { makesReason } = await import("../netlify/lib/match.mts");
  assert.equal(makesReason(["african", "jamaican"]), "makes African and Jamaican food");
  assert.equal(makesReason(["sushi"]), "makes sushi");
  assert.equal(makesReason(["tacos"]), "makes Mexican food");
  assert.equal(makesReason(["bagels", "coffee"]), "makes bagels and coffee");
  assert.equal(makesReason(["breakfast"]), "makes breakfast catering");
});
