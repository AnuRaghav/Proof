// Track A owns this file.
import assert from "node:assert/strict";
import { test } from "node:test";
import { buildRequest, foodFrom, headcountFrom, looksLikeRequest, sellerOrHiring, wantsSomethingElse, requestIdFor, toRequest, type Extracted } from "../netlify/lib/extract.mts";
import type { RawPost } from "../netlify/lib/model.mts";
import { agoToIso, searchSource } from "../netlify/lib/string.mts";

const now = new Date("2026-12-13T13:00:00Z"); // Sunday 8am New York
const post = (text: string, hoursAgo = 2, url = "https://www.reddit.com/r/AskNYC/comments/abc123/x/"): RawPost => ({
  source: "forum",
  url,
  postedAt: new Date(now.getTime() - hoursAgo * 3_600_000).toISOString(),
  text,
});
const extracted = (x: Partial<Extracted>): Extracted => ({ isCateringRequest: true, diets: [], likelihood: 0.8, ...x });

test("sandbox: a demo story becomes a found request; a review is dropped", async () => {
  delete process.env.STRING_API_KEY;
  const [story] = await searchSource("social_story");
  const req = await toRequest(story);
  assert.ok(req);
  assert.equal(req.status, "found");
  assert.equal(req.wants.headcount, 30);
  assert.deepEqual(req.matches, []);
  const review = (await searchSource("social_post")).find((p) => p.text.includes("10/10"))!;
  assert.equal(await toRequest(review), null);
});

test("the free pre-check keeps real asks and drops the rest", () => {
  assert.equal(looksLikeRequest(post("Any recs for catering a team breakfast for ~30 people near Union Sq next Friday?"), now), true);
  assert.equal(looksLikeRequest(post("Who can cater sushi for 20 next Saturday?"), now), true);
  assert.equal(looksLikeRequest(post("Need a birthday cake for 30 on Dec 20, gluten-free if possible."), now), true);
  assert.equal(looksLikeRequest(post("The croissants at that new place are unreal, 10/10"), now), false, "a review");
  assert.equal(looksLikeRequest(post("Best pizza in Astoria?"), now), false, "no group or event");
  assert.equal(looksLikeRequest(post("Looking for catering for a party of 40?", 24 * 20), now), false, "too old");
});

test("ids come from the URL, so the same post is never saved twice", () => {
  assert.equal(requestIdFor("https://www.reddit.com/r/nyc/comments/1/"), requestIdFor("HTTPS://www.reddit.com/r/nyc/comments/1/ "));
  assert.notEqual(requestIdFor("https://a.example/1"), requestIdFor("https://a.example/2"));
  assert.match(requestIdFor("https://a.example/1"), /^req-[0-9a-f]{16}$/);
});

test("String's answer becomes a request; code checks every field", () => {
  const p = post("Planning a team breakfast for ~30 people next Friday near Union Sq, any bakery recs that cater??");
  const req = buildRequest(p, extracted({ food: " breakfast catering ", headcount: 30, eventDate: "2026-12-18", eventTime: "08:00", place: "Union Square", diets: ["Gluten-Free", "gluten-free"], budgetDollars: 300, likelihood: 1.4 }), now)!;
  assert.equal(req.id, requestIdFor(p.url));
  assert.equal(req.status, "found");
  assert.deepEqual(req.wants, { food: "breakfast catering", headcount: 30, eventAt: "2026-12-18T08:00:00-05:00", place: "Union Square", diets: ["gluten-free"], budgetCents: 30000 });
  assert.equal(req.score, 1, "likelihood is clamped to 0–1");
  assert.equal(buildRequest(p, extracted({ headcount: -3, eventDate: "next friday" }), now)!.wants.headcount, 30, "a bad number falls back to the post's own '~30 people'");
  assert.equal(buildRequest(p, extracted({ eventDate: "next friday" }), now)!.wants.eventAt, undefined);
});

test("not a request, or the event already passed: dropped", () => {
  const p = post("Who can cater lunch for our office of 25?");
  assert.equal(buildRequest(p, extracted({ isCateringRequest: false }), now), null);
  assert.equal(buildRequest(p, extracted({ eventDate: "2026-12-01" }), now), null);
});

test("with a key, String's extractor is asked with the schema and its answer is used", async () => {
  process.env.STRING_API_KEY = "test-key";
  const realFetch = globalThis.fetch;
  const calls: { url: string; body: any }[] = [];
  globalThis.fetch = (async (url: string, init: RequestInit) => {
    const body = JSON.parse(init.body as string);
    calls.push({ url, body });
    if (body.url.includes("fallback")) return Response.json({ extracted: false, reason: "schema_mismatch", data: "<html>" });
    return Response.json({ isCateringRequest: true, food: "sushi", headcount: 20, eventDate: "2026-12-19", diets: [], likelihood: 0.7 });
  }) as typeof fetch;
  try {
    const req = await toRequest(post("Who can cater sushi for 20 next Saturday?"), now);
    assert.equal(req?.wants.food, "sushi");
    assert.equal(calls[0].url, "https://request.usestring.ai/v1/fetch");
    assert.equal(calls[0].body.jsonSchema.required.includes("isCateringRequest"), true);
    assert.equal(await toRequest(post("Who can cater sushi for 20 next Saturday?", 2, "https://x.example/fallback"), now), null, "String couldn't fill the schema");
    assert.equal(await toRequest(post("Best bagels in town, 10/10"), now), null);
    assert.equal(calls.length, 2, "the pre-check stopped the review before String was called");
  } finally {
    globalThis.fetch = realFetch;
    delete process.env.STRING_API_KEY;
  }
});

test("a post clearly outside New York is dropped", () => {
  const p = post("Where can I get a large batch of Shish Barak for 10 people?");
  assert.equal(buildRequest(p, extracted({ inNewYorkArea: false }), now), null);
  assert.ok(buildRequest(p, extracted({ inNewYorkArea: true }), now));
  assert.ok(buildRequest(p, extracted({}), now), "unknown counts as yes");
});

test("a search result's '3 days ago' becomes its post time", () => {
  const t = now.getTime();
  assert.equal(agoToIso("4 comments · 3 days ago", t), new Date(t - 3 * 86_400_000).toISOString());
  assert.equal(agoToIso("5 hours ago", t), new Date(t - 5 * 3_600_000).toISOString());
  assert.equal(agoToIso("10+ comments", t), undefined);
});

test("code fixes what String's extractor gets wrong (seen on a real r/AskNYC post)", () => {
  const p = post("Places to order catering?\n\nHey I'm looking for recs for places that do catering for a small party of 12 people. African, Thai or Jamaican would be great.");
  const req = buildRequest(p, extracted({ food: ",", headcount: null, place: ",null,", diets: ["African", "Thai", "Jamaican", "Vegan"] }), now)!;
  assert.equal(req.wants.food, "African, Thai, Jamaican food");
  assert.equal(req.wants.headcount, 12);
  assert.equal(req.wants.place, undefined);
  assert.deepEqual(req.wants.diets, ["vegan"]);
});

test("headcount and food from the post text", () => {
  assert.equal(headcountFrom("breakfast for ~30 next Friday"), 30);
  assert.equal(headcountFrom("40 guests at a rooftop party"), 40);
  assert.equal(headcountFrom("for 8pm on the 20th"), undefined);
  assert.equal(headcountFrom("budget of $500"), undefined);
  assert.equal(foodFrom("Who can cater sushi for 20?"), "sushi");
  assert.equal(foodFrom("Need a caterer for our office"), "catering");
});

test("caterers selling and people hiring are not requests (seen live on Threads)", () => {
  const hiring = "Any NYC companies/Offices looking for reoccurring catering?\n\nLooking for servers, bartenders, event captains, and kitchen support who are reliable";
  assert.equal(sellerOrHiring(hiring), true);
  assert.equal(looksLikeRequest(post(hiring), now), false);
  assert.equal(sellerOrHiring("We cater office lunches for 20 to 200, DM us to book"), true);
  assert.equal(sellerOrHiring("Looking for a caterer for our office lunch for 25, any recs?"), false);
});

test("someone looking for a venue isn't buying food (seen live on r/weddingplanning)", () => {
  const venue = "NEED HELP YALL! Looking for a an EVENT ONLY venue space that allows for outside catering in NYC or Yonkers thats fits 400-500 people.";
  assert.equal(wantsSomethingElse(venue), true);
  assert.equal(looksLikeRequest(post(venue), now), false);
  assert.equal(wantsSomethingElse("Looking for a caterer for our holiday party for 40 at our office"), false);
  assert.equal(looksLikeRequest(post("Looking for a caterer for our holiday party for 40 at our office, recs?"), now), true);
});
