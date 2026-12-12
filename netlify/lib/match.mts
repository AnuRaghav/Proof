// Track B owns this file. Matching rules live in code so they are predictable and testable.
import type { Business, CateringRequest, Match } from "./model.mts";
import { buildSeed } from "./seed.mts";

/**
 * Rank the businesses that could fill a request, best first.
 *
 * To build (Track B): hard checks first (makes that food, within delivery radius, meets the
 * minimum notice, not a blocked date, can reach the minimum order); drop any business that fails.
 * Rank the rest by `score` (0–1) and give human-readable `reasons` ("makes sushi", "1.2 mi away",
 * "free Dec 19") and `warnings` for what it may not meet ("no gluten-free cake on the menu").
 * Leave `draft` empty: draft.mts writes it.
 *
 * Sandbox: returns the seed's matches for the demo requests (without drafts) if those
 * businesses are given; any other request gets no matches.
 */
export function matchRequest(req: CateringRequest, businesses: Business[]): Match[] {
  const ids = new Set(businesses.map((b) => b.id));
  const seeded = buildSeed().requests.find((r) => r.id === req.id);
  return (seeded?.matches ?? [])
    .filter((m) => ids.has(m.businessId))
    .map(({ draft: _draft, ...match }) => match)
    .sort((a, b) => b.score - a.score);
}
