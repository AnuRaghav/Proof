// Track A owns this file. Search runs remember what they turned down, so String isn't paid twice.
import assert from "node:assert/strict";
import { test } from "node:test";
import { type FinderStore, runSearch } from "../netlify/lib/finder.mts";

/** In-memory stand-in for Blobs. */
function memoryStore() {
  const saved = new Map<string, string>();
  const rejected = new Map<string, string>();
  const store: FinderStore = {
    isSaved: async (id, url) => saved.has(id) || [...saved.values()].includes(url),
    wasRejected: async (id) => rejected.has(id),
    rememberRejected: async (id, url) => void rejected.set(id, url),
    save: async (r) => (saved.set(r.id, r.url), { id: r.id }),
  };
  return { store, saved, rejected };
}
const noShot = async () => {};

test("sandbox: a post turned down once is skipped on the next run", async () => {
  delete process.env.STRING_API_KEY;
  const { store, saved, rejected } = memoryStore();
  const first = await runSearch("social_post", new Date(), store, noShot);
  assert.deepEqual([first.candidates, first.saved, first.rejected, first.skipped], [2, 1, 1, 0]);
  assert.equal(rejected.size, 1);
  assert.equal(saved.size, 1);
  const second = await runSearch("social_post", new Date(), store, noShot);
  assert.deepEqual([second.saved, second.rejected, second.skipped], [0, 0, 2], "both posts skipped: one saved, one turned down");
});

test("with a key: String turning a post down is remembered; String failing is not", async () => {
  process.env.STRING_API_KEY = "test-key";
  const realFetch = globalThis.fetch;
  let extractions = 0;
  let failExtraction = true;
  const recent = new Date(Date.now() - 3_600_000).toISOString();
  globalThis.fetch = (async (url: string) => {
    if (url.endsWith("/integrations/reddit/search"))
      return Response.json({ data: [{ title: "Who can cater lunch for our office of 25 next week?", body: "Midtown, any recs?", permalink: "/r/AskNYC/comments/x1/lunch/", createdAt: recent }] });
    extractions++;
    if (failExtraction) return new Response("upstream timeout", { status: 504 });
    return Response.json({ isCateringRequest: false, inNewYorkArea: true, diets: [], likelihood: 0.1 });
  }) as typeof fetch;
  try {
    const { store, rejected } = memoryStore();
    const failed = await runSearch("forum", new Date(), store, noShot);
    assert.equal(failed.rejected, 1);
    assert.equal(rejected.size, 0, "a failed read isn't a verdict");
    failExtraction = false;
    const turnedDown = await runSearch("forum", new Date(), store, noShot);
    assert.equal(turnedDown.rejected, 1);
    assert.equal(rejected.size, 1);
    const before = extractions;
    const third = await runSearch("forum", new Date(), store, noShot);
    assert.equal(third.skipped, 1);
    assert.equal(extractions, before, "String isn't asked again");
  } finally {
    globalThis.fetch = realFetch;
    delete process.env.STRING_API_KEY;
  }
});
