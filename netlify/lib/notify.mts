// Track B owns this file. Tells an owner about a new matched request.
import type { Business, CateringRequest } from "./model.mts";

/**
 * Alert the owner that a request matched their business.
 *
 * The alert owners see is in the app: the Requests tab shows how many replies are waiting for them
 * (worked out from the drafts, so nothing extra is stored). Texts by Twilio are not built: the team
 * chose in-app only for the demo (2026-12-12). This logs, so a run's alerts show in the function log.
 */
export async function alertOwner(business: Business, request: CateringRequest): Promise<void> {
  console.log(`alert: ${business.name} has a new request (${request.wants.food ?? "catering"}, ${request.source})`);
}
