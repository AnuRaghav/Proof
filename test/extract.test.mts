// Track A owns this file. Example test against the sandbox extract; replace with real cases.
import assert from "node:assert/strict";
import { test } from "node:test";
import { toRequest } from "../netlify/lib/extract.mts";
import { searchSource } from "../netlify/lib/string.mts";

test("a demo story becomes a found request with what the poster wants", async () => {
  const [story] = await searchSource("social_story");
  const req = toRequest(story);
  assert.ok(req);
  assert.equal(req.status, "found");
  assert.equal(req.wants.headcount, 30);
  assert.deepEqual(req.matches, []);
});

test("a post that isn't a request is dropped", async () => {
  const posts = await searchSource("social_post");
  const review = posts.find((p) => p.text.includes("10/10"));
  assert.ok(review);
  assert.equal(toRequest(review), null);
});
