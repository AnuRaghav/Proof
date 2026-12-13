// Advertising (docs/feature-advertising.md): planning and wording.
import assert from "node:assert/strict";
import { test } from "node:test";
import type { Ad } from "../netlify/lib/model.mts";
import { ADS_PER_WEEK, planAds, seasonNear, shownWhy, weekOf } from "../netlify/lib/promote.mts";
import { BAKERY_ID, SUSHI_ID, buildSeed } from "../netlify/lib/seed.mts";

const now = new Date("2026-12-14T14:00:00Z"); // a Monday
const seed = buildSeed(now);
const bakery = seed.businesses.find((b) => b.id === BAKERY_ID)!;
const sushi = seed.businesses.find((b) => b.id === SUSHI_ID)!;
const site = "https://proof.test";
const plan = (over: Partial<Parameters<typeof planAds>[0]> = {}) => planAds({ business: bakery, requests: seed.requests, ownPosts: [], pastAds: [], now, site, ...over });

test("weeks start on Monday, New York time", () => {
  assert.equal(weekOf(now), "2026-12-14");
  assert.equal(weekOf(new Date("2026-12-20T23:00:00Z")), "2026-12-14", "Sunday evening is still the same week");
  assert.equal(weekOf(new Date("2026-12-15T03:00:00Z")), "2026-12-14", "late Monday night in New York");
});

test("seasons are found when they run or start within 3 weeks", () => {
  assert.equal(seasonNear(now)?.name, "office holiday parties");
  assert.equal(seasonNear(new Date("2026-04-25T12:00:00Z"))?.name, "Mother's Day brunch");
  assert.equal(seasonNear(new Date("2026-03-15T12:00:00Z")), undefined);
  assert.equal(seasonNear(new Date("2026-12-30T12:00:00Z"))?.name, "New Year's Day brunch", "a season that crosses the new year");
});

test("up to 2 themes a week, one ad per platform, drafted and never posted", () => {
  const ads = plan();
  assert.equal(ads.length, ADS_PER_WEEK * 2, "instagram and facebook when no accounts are listed");
  assert.ok(ads.every((a) => a.status === "drafted" && a.sandbox === true && a.weekOf === "2026-12-14"));
  assert.deepEqual([...new Set(ads.map((a) => a.platform))].sort(), ["facebook", "instagram"]);
  const withX = plan({ business: { ...bakery, socials: { x: "sunshinebagels" } } });
  assert.deepEqual([...new Set(withX.map((a) => a.platform))], ["x"]);
});

test("the wording comes from the menu and the business, with the order link where it works", () => {
  const ads = plan();
  const fb = ads.find((a) => a.platform === "facebook")!;
  assert.match(fb.text, /^Holiday party at the office\? Sunshine Bagels in Ardsley caters: /);
  assert.match(fb.text, /rainbow bagel party platter for 30 \(\$95\)/);
  assert.match(fb.text, /Order 2 days ahead for pickup, or delivery within 5 mi, \$60 minimum\./);
  assert.ok(fb.text.endsWith(fb.orderUrl));
  assert.equal(fb.orderUrl, `${site}/#/b/${BAKERY_ID}?ad=${fb.id}`);
  const ig = ads.find((a) => a.platform === "instagram")!;
  assert.ok(!ig.text.includes("http"), "Instagram captions can't hold a working link");
  assert.match(ig.text, /link in our bio/);
  const menu = new Set(bakery.menu.map((m) => m.id));
  assert.ok(ads.every((a) => a.items.every((i) => menu.has(i.menuItemId))));
  // The two themes offer different items.
  const [a, b] = [ads[0], ads[ads.length - 1]];
  assert.ok(a.items.every((i) => !b.items.some((j) => j.menuItemId === i.menuItemId)));
});

test("reasons give counts, never the people who asked", () => {
  const ads = plan();
  assert.deepEqual(shownWhy(ads[0]), ["5 requests for bagels near you in the last 30 days", "office holiday parties now"]);
  for (const ad of ads) for (const r of seed.requests) assert.ok(!ad.text.includes(r.text.slice(0, 30)) && !ad.text.includes(r.url));
});

test("a sushi shop advertises sushi", () => {
  const ads = plan({ business: sushi });
  assert.ok(ads.length > 0);
  assert.ok(ads.every((a) => /sushi|hand roll|roll platter/i.test(a.text)));
});

test("a week is planned once, and recent themes and posts aren't repeated", () => {
  const first = plan();
  assert.deepEqual(plan({ pastAds: first }), [], "same week: nothing new");
  const lastWeek: Ad[] = first.map((a) => ({ ...a, weekOf: "2026-12-07" }));
  const next = plan({ pastAds: lastWeek });
  assert.ok(next.every((a) => !shownWhy(a).some((w) => w.includes("for bagels")) && !a.why.includes("theme: bagels")), "bagels was last week's theme");
  const posted = plan({ ownPosts: [{ platform: "instagram", text: "Our Rainbow bagel party platter is back! Order now", postedAt: now.toISOString() }] });
  assert.ok(posted.every((a) => !a.items.some((i) => i.menuItemId === "rainbow-party-platter")), "the shop just posted about it");
  assert.ok(posted.every((a) => a.why.includes("not in your recent posts")));
});
