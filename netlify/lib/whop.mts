// Track C owns this file. Payments through Whop.
import type { Business, Draft } from "./model.mts";

/** True when WHOP_API_KEY is missing, so checkouts go to the sandbox order page. */
export const isSandbox = () => !process.env.WHOP_API_KEY;

/**
 * Create the checkout link a buyer pays through for an approved draft.
 *
 * To build (Track C): read Whop's current docs, create a checkout for `draft.totalCents`, paid to
 * `business.whopCompanyId`, with metadata linking back to the draft id so whop-webhook.mts can find
 * it. Confirm Whop allows food sales; if not, note the fallback (Square) in docs/handoff/track-c.md.
 *
 * Sandbox (no key): a link to our own public order page, #/o/<draft id>, on this site.
 */
export async function createCheckout(draft: Draft, business: Business): Promise<{ url: string; sandbox: boolean }> {
  if (!draft.id) throw new Error("A draft needs an id before it can have a checkout");
  if (!isSandbox()) console.log(`createCheckout for ${business.id}: Whop not built yet, using the sandbox order page`);
  const site = process.env.URL ?? "";
  return { url: `${site}/#/o/${draft.id}`, sandbox: true };
}

/**
 * Check that a webhook really came from Whop.
 *
 * To build (Track C): verify the signature header against WHOP_WEBHOOK_SECRET as Whop documents it.
 *
 * Sandbox: always false, so nothing unverified ever creates an order.
 */
export function verifyWebhook(_body: string, _headers: Headers): boolean {
  return false;
}
