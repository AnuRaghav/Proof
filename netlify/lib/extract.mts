// Track A owns this file. Turns a public post into a CateringRequest, or drops it.
import type { CateringRequest, RawPost } from "./model.mts";
import { buildSeed } from "./seed.mts";

/**
 * Decide whether a post is a real catering request and pull out what the person wants.
 *
 * To build (Track A): drop jokes, reviews and people who already chose a place (return null).
 * Fill `wants` (food, headcount, event date, place, diets, budget) and `score` (0–1: how likely
 * it is to become an order). Keep only the post text and URL, never profile data about the
 * poster. The id should come from the URL so the same post is never saved twice. Return status
 * "found" with no matches: matching is Track B's.
 *
 * Sandbox: recognises the seed's demo posts by URL and returns their seeded details; anything else is null.
 */
export function toRequest(post: RawPost, now = new Date()): CateringRequest | null {
  const seeded = buildSeed(now).requests.find((r) => r.url === post.url);
  if (!seeded) return null;
  return { ...seeded, postedAt: post.postedAt, foundAt: now.toISOString(), status: "found", matches: [] };
}
