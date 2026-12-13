// Track B owns this file. One matching pass over the saved requests: pure, so it's tested without Blobs.
import { draftReply } from "./draft.mts";
import { hasExpired, matchRequest } from "./match.mts";
import type { Business, CateringRequest } from "./model.mts";
import { buildSeed } from "./seed.mts";

// The seed's requests are hand-built so the demo's numbers add up (seed.mts): never re-match them.
const SEEDED = new Set(buildSeed().requests.map((r) => r.id));

export type MatchPlan = {
  /** Requests to save: newly matched or newly expired. */
  updates: CateringRequest[];
  /** Who to alert: each business with a new match, and the request. */
  alerts: { business: Business; request: CateringRequest }[];
};

/**
 * Match every "found" request against every business and draft a reply for each match. A request
 * no business fits stays "found", so it's tried again when a business joins or changes its menu.
 * Requests whose event or story has gone are marked "expired".
 */
export function planMatching(requests: CateringRequest[], businesses: Business[], now = new Date()): MatchPlan {
  const plan: MatchPlan = { updates: [], alerts: [] };
  for (const req of requests) {
    if (hasExpired(req, now)) {
      plan.updates.push({ ...req, status: "expired" });
      continue;
    }
    if (req.status !== "found" || SEEDED.has(req.id)) continue;
    // Demo posts only go to demo businesses. Real posts go to every business, demo ones included, so the
    // launch shop (sandbox while its menu is a placeholder) sees real requests; its card says so.
    const pool = req.sandbox ? businesses.filter((b) => b.sandbox) : businesses;
    const matches = matchRequest(req, pool, now).map((m) => ({ ...m, draft: draftReply(req, pool.find((b) => b.id === m.businessId)!, now) }));
    if (!matches.length) continue;
    const matched: CateringRequest = { ...req, status: "matched", matches };
    plan.updates.push(matched);
    for (const m of matches) plan.alerts.push({ business: pool.find((b) => b.id === m.businessId)!, request: matched });
  }
  return plan;
}
