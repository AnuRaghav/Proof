// Track B owns this file. Tells an owner about new work waiting for them.
import type { Business, CateringRequest, Lead } from "./model.mts";
import { pushOwner } from "./whop.mts";

/**
 * Alert the owner that a request matched their business.
 *
 * The Requests tab always shows how many replies are waiting (worked out from the drafts). On top of that,
 * a business connected to Whop gets a push notification in the Whop app (whop.mts, pushOwner): only its own
 * team, never a buyer. Twilio texts are not built. Sandbox businesses only log.
 */
export async function alertOwner(business: Business, request: CateringRequest): Promise<void> {
  const what = request.wants.food ?? "catering";
  console.log(`alert: ${business.name} has a new request (${what}, ${request.source})`);
  const people = request.wants.headcount ? ` for ${request.wants.headcount}` : "";
  await pushOwner(business, { title: "New catering request", content: `Someone nearby wants ${what}${people}. A reply is drafted for you to check.`, restPath: "/" });
}

/** Alert the owner that Proof found events they could feed, each with an offer email drafted. */
export async function alertOwnerLeads(business: Business, leads: Lead[]): Promise<void> {
  if (!leads.length) return;
  console.log(`alert: ${business.name} has ${leads.length} new lead(s)`);
  const first = leads[0].name;
  await pushOwner(business, {
    title: leads.length === 1 ? "New event lead" : `${leads.length} new event leads`,
    content: leads.length === 1 ? `${first} will need food. An offer email is drafted.` : `${first} and ${leads.length - 1} more will need food. Offer emails are drafted.`,
    restPath: "/leads",
  });
}
