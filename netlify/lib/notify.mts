// Track B owns this file. Tells an owner about a new matched request.
import type { Business, CateringRequest } from "./model.mts";

/**
 * Alert the owner that a request matched their business.
 *
 * To build (Track B): an in-app unread count on the Requests tab, web push if time allows, and a
 * Twilio text as a backup only when TWILIO_ACCOUNT_SID, TWILIO_AUTH_TOKEN and TWILIO_FROM are set.
 *
 * Sandbox: logs.
 */
export async function alertOwner(business: Business, request: CateringRequest): Promise<void> {
  console.log(`alertOwner (not built yet): ${business.name} has a new request ${request.id}`);
}
