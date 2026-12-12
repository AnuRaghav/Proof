// Track B owns this file. The reply a business sends; nothing is sent until the owner approves.
import type { Business, CateringRequest, Draft } from "./model.mts";

/**
 * Write a short, friendly reply from the business with a suggested order sized to the headcount.
 *
 * To build (Track B): items, quantities and total come from code (the menu and the headcount);
 * an LLM may only word the message. The reply must read as clearly from the business. Give the
 * draft a unique `id` (the public order page is #/o/<id>) and status "drafted". The payment
 * link is added on approval (decide.mts calls whop.mts).
 *
 * Sandbox: the cheapest menu item that serves the group, in enough quantity, with a plain message.
 */
export function draftReply(req: CateringRequest, business: Business): Draft {
  const headcount = req.wants.headcount ?? 10;
  const item = [...business.menu].sort((a, b) => a.priceCents / a.serves - b.priceCents / b.serves)[0];
  if (!item) return { id: `d-${req.id}-${business.id}`, message: `Hi! ${business.name} can help with this. What would you like?`, items: [], totalCents: 0, status: "drafted" };
  const quantity = Math.max(1, Math.ceil(headcount / item.serves));
  return {
    id: `d-${req.id}-${business.id}`,
    message: `Hi! ${business.name} can cater this: ${quantity} × ${item.name}, $${((quantity * item.priceCents) / 100).toFixed(0)}. Order here:`,
    items: [{ menuItemId: item.id, quantity }],
    totalCents: quantity * item.priceCents,
    status: "drafted",
  };
}
